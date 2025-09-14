from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.core.paginator import Paginator
from django.db.models import Q, Max
from django.utils import timezone
import json
from .models import ChatRoom, Message, MessageReaction, MessageStatus
from .forms import MessageForm, ChatRoomForm, SearchForm
from accounts.models import User


@login_required
def get_chat_rooms(request):
    """Get all chat rooms for the current user"""
    try:
        rooms = ChatRoom.objects.filter(
            participants=request.user,
            is_active=True
        ).annotate(
            last_message_time=Max('messages__created_at')
        ).order_by('-last_message_time')
        
        rooms_data = []
        for room in rooms:
            try:
                # Get last message safely
                last_msg = room.messages.filter(is_deleted=False).first()
                
                room_data = {
                    'id': str(room.id),
                    'name': room.get_display_name(request.user),
                    'room_type': room.room_type,
                    'last_message_time': room.get_last_message_time().isoformat(),
                    'unread_count': room.get_unread_count(request.user),
                    'last_message': last_msg.content[:50] + ('...' if last_msg and len(last_msg.content) > 50 else '') if last_msg else 'No messages yet'
                }
                
                rooms_data.append(room_data)
            except Exception as e:
                print(f"Error processing room {room.id}: {e}")
                continue
        
        return JsonResponse({'rooms': rooms_data})
    except Exception as e:
        print(f"Error in get_chat_rooms: {e}")
        return JsonResponse({'rooms': [], 'error': str(e)})


@login_required
def chat_room_detail(request, room_id):
    """Get details of a specific chat room"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    return JsonResponse({
        'id': room.id,
        'name': room.get_display_name(request.user),
        'room_type': room.room_type,
        'description': room.description,
        'participants': [{
            'id': user.id,
            'username': user.username,
            'first_name': user.first_name,
            'last_name': user.last_name
        } for user in room.participants.all()]
    })


@login_required
@require_http_methods(["POST"])
def create_private_chat(request):
    """Create or get existing private chat between two users"""
    other_user_id = request.POST.get('user_id')
    
    if not other_user_id:
        return JsonResponse({'error': 'user_id is required'}, status=400)
    
    try:
        other_user = User.objects.get(id=other_user_id)
    except User.DoesNotExist:
        return JsonResponse({'error': 'User not found'}, status=404)
    
    if other_user == request.user:
        return JsonResponse({'error': 'Cannot create chat with yourself'}, status=400)
    
    # Check if private chat already exists
    existing_room = ChatRoom.objects.filter(
        room_type='private',
        participants=request.user
    ).filter(participants=other_user).first()
    
    if existing_room:
        return JsonResponse({
            'id': existing_room.id,
            'name': existing_room.get_display_name(request.user),
            'room_type': existing_room.room_type
        })
    
    # Create new private chat
    room = ChatRoom.objects.create(room_type='private')
    room.participants.add(request.user, other_user)
    
    return JsonResponse({
        'id': room.id,
        'name': room.get_display_name(request.user),
        'room_type': room.room_type
    }, status=201)


@login_required
def room_messages(request, room_id):
    """Get messages for a specific room"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    # Mark messages as read
    unread_messages = Message.objects.filter(
        room=room
    ).exclude(sender=request.user).exclude(
        read_by__user=request.user,
        read_by__status='read'
    )
    
    for message in unread_messages:
        MessageStatus.objects.update_or_create(
            message=message,
            user=request.user,
            defaults={'status': 'read'}
        )
    
    messages_qs = Message.objects.filter(room=room, is_deleted=False).order_by('-created_at')
    paginator = Paginator(messages_qs, 50)
    page_number = request.GET.get('page', 1)
    page_obj = paginator.get_page(page_number)
    
    messages_data = []
    for message in page_obj:
        messages_data.append({
            'id': message.id,
            'content': message.content,
            'sender': {
                'id': message.sender.id,
                'username': message.sender.username,
                'first_name': message.sender.first_name,
                'last_name': message.sender.last_name
            },
            'created_at': message.created_at.isoformat(),
            'message_type': message.message_type,
            'file_url': message.file.url if message.file else None,
            'is_edited': message.is_edited,
            'reply_to': message.reply_to.id if message.reply_to else None
        })
    
    return JsonResponse({
        'messages': messages_data,
        'has_next': page_obj.has_next(),
        'has_previous': page_obj.has_previous(),
        'page_number': page_obj.number,
        'total_pages': paginator.num_pages
    })


@login_required
@require_http_methods(["POST"])
def send_message(request, room_id):
    """Send a message to a room"""
    try:
        room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
        
        # Debug: Print received data
        print(f"Received POST data: {request.POST}")
        print(f"Room ID: {room_id}")
        print(f"User: {request.user}")
        
        form = MessageForm(request.POST, request.FILES)
        
        if form.is_valid():
            message = form.save(commit=False)
            message.room = room
            message.sender = request.user
            
            # Set message type based on content
            if message.file:
                if message.file.name.lower().endswith(('.jpg', '.jpeg', '.png', '.gif', '.webp')):
                    message.message_type = 'image'
                elif message.file.name.lower().endswith(('.mp4', '.avi', '.mov', '.wmv')):
                    message.message_type = 'video'
                elif message.file.name.lower().endswith(('.mp3', '.wav', '.ogg')):
                    message.message_type = 'audio'
                else:
                    message.message_type = 'file'
            else:
                message.message_type = 'text'
            
            message.save()
            
            # Create message status for all participants except sender
            try:
                for participant in room.participants.exclude(id=request.user.id):
                    MessageStatus.objects.create(
                        message=message,
                        user=participant,
                        status='delivered'
                    )
            except Exception as e:
                print(f"Error creating message status: {e}")
            
            return JsonResponse({
                'id': str(message.id),
                'content': message.content,
                'sender': {
                    'id': message.sender.id,
                    'username': message.sender.username,
                    'first_name': message.sender.first_name,
                    'last_name': message.sender.last_name
                },
                'created_at': message.created_at.isoformat(),
                'message_type': message.message_type,
                'file_url': message.file.url if message.file else None
            }, status=201)
        else:
            print(f"Form errors: {form.errors}")
            return JsonResponse({'errors': form.errors}, status=400)
            
    except Exception as e:
        print(f"Error in send_message: {e}")
        return JsonResponse({'error': str(e)}, status=500)


@login_required
@require_http_methods(["POST"])
def edit_message(request, message_id):
    """Edit a message"""
    message = get_object_or_404(Message, id=message_id, sender=request.user)
    
    new_content = request.POST.get('content')
    if new_content:
        message.content = new_content
        message.is_edited = True
        message.save()
        
        return JsonResponse({
            'id': message.id,
            'content': message.content,
            'is_edited': message.is_edited
        })
    
    return JsonResponse({'error': 'Content is required'}, status=400)


@login_required
@require_http_methods(["POST"])
def delete_message(request, message_id):
    """Delete a message"""
    message = get_object_or_404(Message, id=message_id, sender=request.user)
    message.is_deleted = True
    message.save()
    
    return JsonResponse({'message': 'Message deleted successfully'})


@login_required
@require_http_methods(["POST"])
def add_reaction(request, message_id):
    """Add or update reaction to a message"""
    message = get_object_or_404(Message, id=message_id, room__participants=request.user)
    reaction_emoji = request.POST.get('reaction')
    
    if not reaction_emoji:
        return JsonResponse({'error': 'Reaction is required'}, status=400)
    
    reaction, created = MessageReaction.objects.update_or_create(
        message=message,
        user=request.user,
        defaults={'reaction': reaction_emoji}
    )
    
    return JsonResponse({
        'id': reaction.id,
        'reaction': reaction.reaction,
        'created': created
    }, status=201 if created else 200)


@login_required
@require_http_methods(["POST"])
def remove_reaction(request, message_id):
    """Remove reaction from a message"""
    try:
        reaction = MessageReaction.objects.get(
            message_id=message_id,
            user=request.user
        )
        reaction.delete()
        return JsonResponse({'message': 'Reaction removed'})
    except MessageReaction.DoesNotExist:
        return JsonResponse({'error': 'Reaction not found'}, status=404)


@login_required
@require_http_methods(["POST"])
def update_typing_status(request, room_id):
    """Update typing status for a user in a room"""
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    is_typing = request.POST.get('is_typing', 'false').lower() == 'true'
    
    typing_status, created = TypingStatus.objects.get_or_create(
        room=room,
        user=request.user,
        defaults={'is_typing': is_typing}
    )
    
    if not created:
        typing_status.is_typing = is_typing
        typing_status.save()
    
    return JsonResponse({'status': 'updated'})


@login_required
def search_messages(request, room_id):
    """Search messages in a room"""
    query = request.GET.get('q', '')
    if len(query) < 2:
        return JsonResponse({'messages': []})
    
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    
    messages = Message.objects.filter(
        room=room,
        content__icontains=query,
        is_deleted=False
    ).order_by('-created_at')[:50]
    
    messages_data = [{
        'id': message.id,
        'content': message.content,
        'sender': {
            'id': message.sender.id,
            'username': message.sender.username,
            'first_name': message.sender.first_name,
            'last_name': message.sender.last_name
        },
        'created_at': message.created_at.isoformat(),
        'message_type': message.message_type
    } for message in messages]
    
    return JsonResponse({'messages': messages_data})


@login_required
@require_http_methods(["POST"])
def upload_file(request):
    """Handle file uploads for messages"""
    if 'file' not in request.FILES:
        return JsonResponse({'error': 'No file provided'}, status=400)
    
    file = request.FILES['file']
    
    try:
        from .file_handlers import FileHandler
        result = FileHandler.process_file(file, request.user.id)
        return JsonResponse(result, status=201)
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)
    except Exception as e:
        return JsonResponse({'error': 'File upload failed'}, status=500)


# Web views
def chat_home(request):
    if not request.user.is_authenticated:
        return redirect('/accounts/login/')
    
    # Prepare user data for JavaScript
    user_data = {
        'id': request.user.id,
        'username': request.user.username,
        'email': request.user.email,
        'first_name': request.user.first_name,
        'last_name': request.user.last_name,
        'profile_picture': request.user.profile_picture.url if hasattr(request.user, 'profile_picture') and request.user.profile_picture else None,
    }
    
    context = {
        'user_data': json.dumps(user_data),
        'user': request.user  # Also pass user object for template
    }
    
    response = render(request, 'chat/clean_home.html', context)
    
    # Add cache-busting headers to prevent caching issues
    response['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    response['Pragma'] = 'no-cache'
    response['Expires'] = '0'
    
    return response


@login_required
def get_current_user(request):
    """API endpoint to get current user data"""
    user_data = {
        'id': request.user.id,
        'username': request.user.username,
        'email': request.user.email,
        'first_name': request.user.first_name,
        'last_name': request.user.last_name,
        'profile_picture': request.user.profile_picture.url if hasattr(request.user, 'profile_picture') and request.user.profile_picture else None,
    }
    return JsonResponse(user_data)


@login_required
def chat_room(request, room_id):
    room = get_object_or_404(ChatRoom, id=room_id, participants=request.user)
    return render(request, 'chat/room.html', {'room': room})
