import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from .models import ChatRoom, Message, MessageStatus, TypingStatus
from .serializers import MessageSerializer

User = get_user_model()


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_id = self.scope['url_route']['kwargs']['room_id']
        self.room_group_name = f'chat_{self.room_id}'
        self.user = self.scope['user']

        if self.user.is_anonymous:
            await self.close()
            return

        # Check if user is participant in the room
        room_exists = await self.check_room_access()
        if not room_exists:
            await self.close()
            return

        # Join room group
        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name
        )

        await self.accept()

        # Update user online status
        await self.update_user_online_status(True)

        # Send user joined notification
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'user_status',
                'user_id': self.user.id,
                'username': self.user.username,
                'status': 'joined'
            }
        )

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            # Update user offline status
            await self.update_user_online_status(False)

            # Send user left notification
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'user_status',
                    'user_id': self.user.id,
                    'username': self.user.username,
                    'status': 'left'
                }
            )

            # Leave room group
            await self.channel_layer.group_discard(
                self.room_group_name,
                self.channel_name
            )

    async def receive(self, text_data):
        try:
            text_data_json = json.loads(text_data)
            message_type = text_data_json.get('type')

            if message_type == 'chat_message':
                await self.handle_chat_message(text_data_json)
            elif message_type == 'typing':
                await self.handle_typing_status(text_data_json)
            elif message_type == 'message_read':
                await self.handle_message_read(text_data_json)
            elif message_type == 'reaction':
                await self.handle_reaction(text_data_json)

        except json.JSONDecodeError:
            await self.send(text_data=json.dumps({
                'error': 'Invalid JSON'
            }))

    async def handle_chat_message(self, data):
        content = data.get('message', '')
        reply_to_id = data.get('reply_to')
        message_type = data.get('message_type', 'text')

        if not content.strip() and message_type == 'text':
            return

        # Save message to database
        message = await self.save_message(content, reply_to_id, message_type)
        
        if message:
            # Serialize message
            message_data = await self.serialize_message(message)

            # Send message to room group
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat_message',
                    'message': message_data
                }
            )

    async def handle_typing_status(self, data):
        is_typing = data.get('is_typing', False)
        
        # Update typing status in database
        await self.update_typing_status(is_typing)

        # Send typing status to room group
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'typing_status',
                'user_id': self.user.id,
                'username': self.user.username,
                'is_typing': is_typing
            }
        )

    async def handle_message_read(self, data):
        message_id = data.get('message_id')
        if message_id:
            await self.mark_message_as_read(message_id)

    async def handle_reaction(self, data):
        message_id = data.get('message_id')
        reaction = data.get('reaction')
        action = data.get('action', 'add')  # add or remove

        if message_id and reaction:
            success = await self.handle_message_reaction(message_id, reaction, action)
            if success:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'message_reaction',
                        'message_id': message_id,
                        'user_id': self.user.id,
                        'username': self.user.username,
                        'reaction': reaction,
                        'action': action
                    }
                )

    # WebSocket message handlers
    async def chat_message(self, event):
        await self.send(text_data=json.dumps({
            'type': 'chat_message',
            'message': event['message']
        }))

    async def typing_status(self, event):
        # Don't send typing status to the user who is typing
        if event['user_id'] != self.user.id:
            await self.send(text_data=json.dumps({
                'type': 'typing_status',
                'user_id': event['user_id'],
                'username': event['username'],
                'is_typing': event['is_typing']
            }))

    async def user_status(self, event):
        await self.send(text_data=json.dumps({
            'type': 'user_status',
            'user_id': event['user_id'],
            'username': event['username'],
            'status': event['status']
        }))

    async def message_reaction(self, event):
        await self.send(text_data=json.dumps({
            'type': 'message_reaction',
            'message_id': event['message_id'],
            'user_id': event['user_id'],
            'username': event['username'],
            'reaction': event['reaction'],
            'action': event['action']
        }))

    # Database operations
    @database_sync_to_async
    def check_room_access(self):
        try:
            room = ChatRoom.objects.get(id=self.room_id, participants=self.user)
            return True
        except ChatRoom.DoesNotExist:
            return False

    @database_sync_to_async
    def save_message(self, content, reply_to_id=None, message_type='text'):
        try:
            room = ChatRoom.objects.get(id=self.room_id)
            reply_to = None
            
            if reply_to_id:
                try:
                    reply_to = Message.objects.get(id=reply_to_id, room=room)
                except Message.DoesNotExist:
                    pass

            message = Message.objects.create(
                room=room,
                sender=self.user,
                content=content,
                message_type=message_type,
                reply_to=reply_to
            )

            # Create message status for all participants except sender
            for participant in room.participants.exclude(id=self.user.id):
                MessageStatus.objects.create(
                    message=message,
                    user=participant,
                    status='delivered'
                )

            return message
        except Exception as e:
            print(f"Error saving message: {e}")
            return None

    @database_sync_to_async
    def serialize_message(self, message):
        serializer = MessageSerializer(message)
        return serializer.data

    @database_sync_to_async
    def update_typing_status(self, is_typing):
        try:
            room = ChatRoom.objects.get(id=self.room_id)
            typing_status, created = TypingStatus.objects.get_or_create(
                room=room,
                user=self.user,
                defaults={'is_typing': is_typing}
            )
            if not created:
                typing_status.is_typing = is_typing
                typing_status.save()
        except Exception as e:
            print(f"Error updating typing status: {e}")

    @database_sync_to_async
    def mark_message_as_read(self, message_id):
        try:
            message = Message.objects.get(id=message_id, room_id=self.room_id)
            MessageStatus.objects.update_or_create(
                message=message,
                user=self.user,
                defaults={'status': 'read'}
            )
        except Exception as e:
            print(f"Error marking message as read: {e}")

    @database_sync_to_async
    def handle_message_reaction(self, message_id, reaction, action):
        try:
            from .models import MessageReaction
            message = Message.objects.get(id=message_id, room_id=self.room_id)
            
            if action == 'add':
                MessageReaction.objects.update_or_create(
                    message=message,
                    user=self.user,
                    defaults={'reaction': reaction}
                )
            elif action == 'remove':
                MessageReaction.objects.filter(
                    message=message,
                    user=self.user
                ).delete()
            
            return True
        except Exception as e:
            print(f"Error handling reaction: {e}")
            return False

    @database_sync_to_async
    def update_user_online_status(self, is_online):
        try:
            self.user.is_online = is_online
            self.user.save(update_fields=['is_online', 'last_seen'])
        except Exception as e:
            print(f"Error updating user online status: {e}")
