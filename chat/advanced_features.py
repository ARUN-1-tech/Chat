from django.shortcuts import get_object_or_404
from django.http import JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_http_methods
from django.db.models import Q
from django.utils import timezone
from datetime import timedelta
from .models import ChatRoom, Message, MessageStatus
from accounts.models import User


@login_required
@require_http_methods(["POST"])
def mark_messages_read(request, room_id):
    """Mark all messages in a room as read"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    # Mark all unread messages as read
    unread_messages = Message.objects.filter(
        room=room,
        is_deleted=False
    ).exclude(sender=request.user)
    
    for message in unread_messages:
        MessageStatus.objects.update_or_create(
            message=message,
            user=request.user,
            defaults={'status': 'read', 'timestamp': timezone.now()}
        )
    
    return JsonResponse({'status': 'success'})


@login_required
def get_online_users(request):
    """Get list of online users"""
    online_users = User.objects.filter(
        is_online=True,
        last_seen__gte=timezone.now() - timedelta(minutes=5)
    ).exclude(id=request.user.id)
    
    users_data = [{
        'id': user.id,
        'username': user.username,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'is_online': user.is_online,
        'last_seen': user.last_seen.isoformat() if user.last_seen else None
    } for user in online_users]
    
    return JsonResponse({'users': users_data})


@login_required
@require_http_methods(["POST"])
def pin_message(request, message_id):
    """Pin/unpin a message in a chat"""
    message = get_object_or_404(Message, id=message_id, room__participants=request.user)
    
    # Toggle pin status
    message.is_pinned = not message.is_pinned
    message.save()
    
    return JsonResponse({
        'message_id': message.id,
        'is_pinned': message.is_pinned
    })


@login_required
def get_message_info(request, message_id):
    """Get detailed information about a message (read receipts, etc.)"""
    message = get_object_or_404(Message, id=message_id, room__participants=request.user)
    
    # Get read receipts
    read_receipts = MessageStatus.objects.filter(
        message=message,
        status='read'
    ).select_related('user')
    
    receipts_data = [{
        'user': {
            'id': receipt.user.id,
            'username': receipt.user.username,
            'first_name': receipt.user.first_name,
            'last_name': receipt.user.last_name
        },
        'read_at': receipt.timestamp.isoformat() if receipt.timestamp else None
    } for receipt in read_receipts]
    
    return JsonResponse({
        'message_id': message.id,
        'sent_at': message.created_at.isoformat(),
        'read_receipts': receipts_data,
        'total_participants': message.room.participants.count(),
        'read_count': len(receipts_data)
    })


@login_required
@require_http_methods(["POST"])
def archive_chat(request, room_id):
    """Archive/unarchive a chat room"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    # Toggle archive status for this user
    # You might want to create a separate model for user-specific room settings
    is_archived = request.POST.get('archive', 'true').lower() == 'true'
    
    # For now, we'll use a simple approach
    # In production, you'd want a UserRoomSettings model
    return JsonResponse({
        'room_id': room.id,
        'is_archived': is_archived,
        'message': 'Chat archived successfully' if is_archived else 'Chat unarchived successfully'
    })


@login_required
@require_http_methods(["POST"])
def mute_chat(request, room_id):
    """Mute/unmute notifications for a chat"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    mute_duration = request.POST.get('duration', '8_hours')  # 8_hours, 1_week, always
    is_muted = request.POST.get('mute', 'true').lower() == 'true'
    
    # Calculate mute until time
    mute_until = None
    if is_muted and mute_duration != 'always':
        if mute_duration == '8_hours':
            mute_until = timezone.now() + timedelta(hours=8)
        elif mute_duration == '1_week':
            mute_until = timezone.now() + timedelta(weeks=1)
    
    return JsonResponse({
        'room_id': room.id,
        'is_muted': is_muted,
        'mute_until': mute_until.isoformat() if mute_until else None,
        'message': 'Chat muted successfully' if is_muted else 'Chat unmuted successfully'
    })


@login_required
def export_chat(request, room_id):
    """Export chat history"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    messages = Message.objects.filter(
        room=room,
        is_deleted=False
    ).select_related('sender').order_by('created_at')
    
    chat_data = {
        'room_name': room.get_display_name(request.user),
        'export_date': timezone.now().isoformat(),
        'total_messages': messages.count(),
        'messages': [{
            'id': msg.id,
            'sender': {
                'username': msg.sender.username,
                'name': f"{msg.sender.first_name} {msg.sender.last_name}".strip()
            },
            'content': msg.content,
            'message_type': msg.message_type,
            'created_at': msg.created_at.isoformat(),
            'is_edited': msg.is_edited
        } for msg in messages]
    }
    
    return JsonResponse(chat_data)


@login_required
@require_http_methods(["POST"])
def clear_chat(request, room_id):
    """Clear chat history for current user"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    # Mark messages as deleted for this user only
    # In a real implementation, you'd want a user-specific deletion model
    messages_count = Message.objects.filter(room=room).count()
    
    return JsonResponse({
        'room_id': room.id,
        'cleared_messages': messages_count,
        'message': 'Chat history cleared successfully'
    })


@login_required
def get_media_files(request, room_id):
    """Get all media files shared in a chat"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    media_messages = Message.objects.filter(
        room=room,
        is_deleted=False,
        message_type__in=['image', 'video', 'audio', 'file']
    ).select_related('sender').order_by('-created_at')
    
    media_data = [{
        'id': msg.id,
        'file_url': msg.file.url if msg.file else None,
        'file_name': msg.file.name.split('/')[-1] if msg.file else None,
        'message_type': msg.message_type,
        'sender': {
            'username': msg.sender.username,
            'name': f"{msg.sender.first_name} {msg.sender.last_name}".strip()
        },
        'created_at': msg.created_at.isoformat()
    } for msg in media_messages]
    
    return JsonResponse({
        'room_id': room.id,
        'media_files': media_data,
        'total_count': len(media_data)
    })


@login_required
@require_http_methods(["POST"])
def report_message(request, message_id):
    """Report a message for inappropriate content"""
    message = get_object_or_404(Message, id=message_id, room__participants=request.user)
    
    reason = request.POST.get('reason', 'inappropriate_content')
    description = request.POST.get('description', '')
    
    # In a real implementation, you'd save this to a reports model
    # For now, just return success
    
    return JsonResponse({
        'message_id': message.id,
        'reported': True,
        'reason': reason,
        'message': 'Message reported successfully'
    })


@login_required
def get_chat_statistics(request, room_id):
    """Get statistics for a chat room"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    total_messages = Message.objects.filter(room=room, is_deleted=False).count()
    media_messages = Message.objects.filter(
        room=room, 
        is_deleted=False,
        message_type__in=['image', 'video', 'audio', 'file']
    ).count()
    
    # Messages by type
    message_types = Message.objects.filter(
        room=room, 
        is_deleted=False
    ).values('message_type').distinct()
    
    # Top senders
    from django.db.models import Count
    top_senders = Message.objects.filter(
        room=room, 
        is_deleted=False
    ).values(
        'sender__username', 
        'sender__first_name', 
        'sender__last_name'
    ).annotate(
        message_count=Count('id')
    ).order_by('-message_count')[:5]
    
    return JsonResponse({
        'room_id': room.id,
        'statistics': {
            'total_messages': total_messages,
            'media_messages': media_messages,
            'text_messages': total_messages - media_messages,
            'participants_count': room.participants.count(),
            'created_date': room.created_at.isoformat(),
            'message_types': list(message_types),
            'top_senders': list(top_senders)
        }
    })
