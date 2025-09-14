from django.db import models
from django.conf import settings
import uuid


class ChatRoom(models.Model):
    ROOM_TYPES = [
        ('private', 'Private Chat'),
        ('group', 'Group Chat'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255, blank=True)
    room_type = models.CharField(max_length=10, choices=ROOM_TYPES, default='private')
    participants = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='chat_rooms')
    admin = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='admin_rooms', null=True, blank=True)
    description = models.TextField(blank=True)
    room_image = models.ImageField(upload_to='room_images/', blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        if self.room_type == 'private':
            participants = list(self.participants.all())
            if len(participants) == 2:
                return f"Chat between {participants[0].username} and {participants[1].username}"
            return f"Private chat {self.id}"
        return self.name or f"Group chat {self.id}"

    @property
    def last_message(self):
        return self.messages.first()

    def get_other_participant(self, user):
        """Get the other participant in a private chat"""
        if self.room_type == 'private':
            return self.participants.exclude(id=user.id).first()
        return None

    def get_display_name(self, user):
        """Get display name for the chat room"""
        if self.room_type == 'private':
            other_user = self.get_other_participant(user)
            if other_user:
                return f"{other_user.first_name} {other_user.last_name}".strip() or other_user.username
            return "Private Chat"
        return self.name or "Group Chat"

    def get_unread_count(self, user):
        """Get unread message count for a user in this room"""
        try:
            # Simple implementation: count all messages in room excluding user's own messages
            # This is a basic version - can be enhanced with read receipts later
            return self.messages.filter(
                is_deleted=False
            ).exclude(sender=user).count()
        except Exception as e:
            print(f"Error getting unread count for room {self.id}: {e}")
            return 0

    def get_last_message_time(self):
        """Get the timestamp of the last message"""
        try:
            last_msg = self.messages.filter(is_deleted=False).first()
            return last_msg.created_at if last_msg else self.created_at
        except Exception as e:
            print(f"Error getting last message time for room {self.id}: {e}")
            return self.created_at


class Message(models.Model):
    MESSAGE_TYPES = [
        ('text', 'Text'),
        ('image', 'Image'),
        ('file', 'File'),
        ('audio', 'Audio'),
        ('video', 'Video'),
        ('location', 'Location'),
        ('system', 'System'),
    ]

    STATUS_CHOICES = [
        ('sent', 'Sent'),
        ('delivered', 'Delivered'),
        ('read', 'Read'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(ChatRoom, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='sent_messages')
    message_type = models.CharField(max_length=10, choices=MESSAGE_TYPES, default='text')
    content = models.TextField(blank=True)
    file = models.FileField(upload_to='message_files/', blank=True, null=True)
    thumbnail = models.ImageField(upload_to='message_thumbnails/', blank=True, null=True)
    file_size = models.PositiveIntegerField(null=True, blank=True)
    file_name = models.CharField(max_length=255, blank=True)
    reply_to = models.ForeignKey('self', on_delete=models.CASCADE, null=True, blank=True, related_name='replies')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='sent')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_edited = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.sender.username}: {self.content[:50]}..."

    def save(self, *args, **kwargs):
        # Update room's updated_at when a new message is created
        if not self.pk:
            self.room.updated_at = self.created_at or models.functions.Now()
            self.room.save(update_fields=['updated_at'])
        super().save(*args, **kwargs)


class MessageStatus(models.Model):
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name='read_by')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    status = models.CharField(max_length=10, choices=Message.STATUS_CHOICES, default='delivered')
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['message', 'user']

    def __str__(self):
        return f"{self.user.username} - {self.message.id} - {self.status}"


class MessageReaction(models.Model):
    REACTION_CHOICES = [
        ('👍', 'Thumbs Up'),
        ('❤️', 'Heart'),
        ('😂', 'Laugh'),
        ('😮', 'Wow'),
        ('😢', 'Sad'),
        ('😡', 'Angry'),
    ]

    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name='reactions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    reaction = models.CharField(max_length=10, choices=REACTION_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['message', 'user']

    def __str__(self):
        return f"{self.user.username} reacted {self.reaction} to {self.message.id}"


class TypingStatus(models.Model):
    room = models.ForeignKey(ChatRoom, on_delete=models.CASCADE, related_name='typing_users')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    is_typing = models.BooleanField(default=False)
    last_typed = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['room', 'user']

    def __str__(self):
        return f"{self.user.username} typing in {self.room}"
