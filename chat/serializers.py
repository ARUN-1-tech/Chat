from rest_framework import serializers
from .models import ChatRoom, Message, MessageStatus, MessageReaction, TypingStatus
from accounts.serializers import UserSerializer


class MessageSerializer(serializers.ModelSerializer):
    sender = UserSerializer(read_only=True)
    reply_to = serializers.SerializerMethodField()
    reactions = serializers.SerializerMethodField()
    read_by_count = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ['id', 'room', 'sender', 'message_type', 'content', 'file', 'thumbnail',
                 'file_size', 'file_name', 'reply_to', 'status', 'created_at', 'updated_at',
                 'is_edited', 'is_deleted', 'reactions', 'read_by_count']
        read_only_fields = ['id', 'sender', 'created_at', 'updated_at']

    def get_reply_to(self, obj):
        if obj.reply_to:
            return {
                'id': obj.reply_to.id,
                'sender': obj.reply_to.sender.username,
                'content': obj.reply_to.content[:100],
                'message_type': obj.reply_to.message_type
            }
        return None

    def get_reactions(self, obj):
        reactions = {}
        for reaction in obj.reactions.all():
            if reaction.reaction not in reactions:
                reactions[reaction.reaction] = []
            reactions[reaction.reaction].append(reaction.user.username)
        return reactions

    def get_read_by_count(self, obj):
        return obj.read_by.filter(status='read').count()


class ChatRoomSerializer(serializers.ModelSerializer):
    participants = UserSerializer(many=True, read_only=True)
    last_message = MessageSerializer(read_only=True)
    unread_count = serializers.SerializerMethodField()
    other_participant = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = ['id', 'name', 'room_type', 'participants', 'admin', 'description',
                 'room_image', 'created_at', 'updated_at', 'is_active', 'last_message',
                 'unread_count', 'other_participant']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_unread_count(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.messages.exclude(
                read_by__user=request.user,
                read_by__status='read'
            ).exclude(sender=request.user).count()
        return 0

    def get_other_participant(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and obj.room_type == 'private':
            other_user = obj.get_other_participant(request.user)
            if other_user:
                return UserSerializer(other_user).data
        return None


class MessageCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ['room', 'message_type', 'content', 'file', 'reply_to']

    def create(self, validated_data):
        validated_data['sender'] = self.context['request'].user
        return super().create(validated_data)


class MessageReactionSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = MessageReaction
        fields = ['id', 'message', 'user', 'reaction', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']

    def create(self, validated_data):
        validated_data['user'] = self.context['request'].user
        # Remove existing reaction from this user for this message
        MessageReaction.objects.filter(
            message=validated_data['message'],
            user=validated_data['user']
        ).delete()
        return super().create(validated_data)


class TypingStatusSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = TypingStatus
        fields = ['room', 'user', 'is_typing', 'last_typed']
        read_only_fields = ['user', 'last_typed']
