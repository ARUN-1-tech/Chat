from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import login, authenticate, logout
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.db.models import Q
from .forms import UserRegistrationForm, UserLoginForm, UserProfileForm
from .models import User, FriendRequest, Friendship


def register_view(request):
    if request.method == 'POST':
        form = UserRegistrationForm(request.POST)
        if form.is_valid():
            user = form.save()
            messages.success(request, 'Account created successfully! Please log in.')
            return redirect('login')
    else:
        form = UserRegistrationForm()
    
    return render(request, 'accounts/register.html', {'form': form})


def login_view(request):
    if request.method == 'POST':
        form = UserLoginForm(request, data=request.POST)
        if form.is_valid():
            user = form.get_user()
            login(request, user)
            
            # Update online status
            user.is_online = True
            user.save()
            
            messages.success(request, 'Login successful!')
            return redirect('chat_home')
    else:
        form = UserLoginForm()
    
    return render(request, 'accounts/login.html', {'form': form})


def logout_view(request):
    if request.user.is_authenticated:
        # Update offline status
        request.user.is_online = False
        request.user.save()
        
        logout(request)
        messages.success(request, 'Logged out successfully!')
    
    return redirect('login')


@login_required
def profile_view(request):
    if request.method == 'POST':
        form = UserProfileForm(request.POST, request.FILES, instance=request.user)
        if form.is_valid():
            form.save()
            messages.success(request, 'Profile updated successfully!')
            return redirect('profile')
    else:
        form = UserProfileForm(instance=request.user)
    
    return render(request, 'accounts/profile.html', {'form': form})


# Friend Request Views
@login_required
@require_http_methods(["POST"])
def send_friend_request(request):
    receiver_id = request.POST.get('user_id')
    message = request.POST.get('message', '')
    
    try:
        receiver = get_object_or_404(User, id=receiver_id)
        
        if receiver == request.user:
            return JsonResponse({'error': 'Cannot send friend request to yourself'}, status=400)
        
        # Check if already friends
        if Friendship.are_friends(request.user, receiver):
            return JsonResponse({'error': 'Already friends'}, status=400)
        
        # Check if request already exists
        existing_request = FriendRequest.objects.filter(
            sender=request.user, receiver=receiver, status='pending'
        ).first()
        
        if existing_request:
            return JsonResponse({'error': 'Friend request already sent'}, status=400)
        
        # Create friend request
        friend_request = FriendRequest.objects.create(
            sender=request.user,
            receiver=receiver,
            message=message
        )
        
        return JsonResponse({
            'success': True,
            'message': 'Friend request sent successfully'
        })
        
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)


@login_required
@require_http_methods(["POST"])
def respond_friend_request(request, request_id):
    friend_request = get_object_or_404(FriendRequest, id=request_id, receiver=request.user)
    action = request.POST.get('action')
    
    if action == 'accept':
        # Create friendship
        Friendship.objects.create(user1=friend_request.sender, user2=request.user)
        Friendship.objects.create(user1=request.user, user2=friend_request.sender)
        
        friend_request.status = 'accepted'
        friend_request.save()
        
        # Create or get existing private chat room between the two users
        from chat.models import ChatRoom
        existing_room = ChatRoom.objects.filter(
            room_type='private',
            participants=friend_request.sender
        ).filter(participants=request.user).first()
        
        if not existing_room:
            # Create new private chat room
            room = ChatRoom.objects.create(
                room_type='private',
                name=f"Chat between {request.user.username} and {friend_request.sender.username}"
            )
            room.participants.add(request.user, friend_request.sender)
        
        return JsonResponse({
            'success': True,
            'message': f'You are now friends with {friend_request.sender.get_full_name()}'
        })
    
    elif action == 'decline':
        friend_request.status = 'declined'
        friend_request.save()
        
        return JsonResponse({
            'success': True,
            'message': 'Friend request declined'
        })
    
    return JsonResponse({'success': False, 'error': 'Invalid action'})


@login_required
def get_friend_requests(request):
    # Get pending friend requests
    received_requests = FriendRequest.objects.filter(
        receiver=request.user, 
        status='pending'
    ).select_related('sender')
    
    sent_requests = FriendRequest.objects.filter(
        sender=request.user, 
        status='pending'
    ).select_related('receiver')
    
    received_data = [{
        'id': req.id,
        'sender': {
            'id': req.sender.id,
            'username': req.sender.username,
            'full_name': req.sender.full_name,
            'profile_picture': req.sender.profile_picture.url if req.sender.profile_picture else None
        },
        'message': req.message,
        'created_at': req.created_at.isoformat()
    } for req in received_requests]
    
    sent_data = [{
        'id': req.id,
        'receiver': {
            'id': req.receiver.id,
            'username': req.receiver.username,
            'full_name': req.receiver.full_name,
            'profile_picture': req.receiver.profile_picture.url if req.receiver.profile_picture else None
        },
        'message': req.message,
        'created_at': req.created_at.isoformat()
    } for req in sent_requests]
    
    return JsonResponse({
        'received_requests': received_data,
        'sent_requests': sent_data
    })


@login_required
def get_friends(request):
    friends = Friendship.get_friends(request.user)
    
    friends_data = [{
        'id': friend.id,
        'username': friend.username,
        'full_name': friend.full_name,
        'profile_picture': friend.profile_picture.url if friend.profile_picture else None,
        'is_online': friend.is_online,
        'last_seen': friend.last_seen.isoformat() if friend.last_seen else None
    } for friend in friends]
    
    return JsonResponse({'friends': friends_data})


@login_required
def search_users_for_friends(request):
    query = request.GET.get('q', '').strip()
    
    if not query:
        return JsonResponse({'users': []})
    
    # Search users excluding current user and existing friends
    friends = Friendship.get_friends(request.user)
    friend_ids = [friend.id for friend in friends]
    friend_ids.append(request.user.id)
    
    users = User.objects.filter(
        Q(username__icontains=query) |
        Q(first_name__icontains=query) |
        Q(last_name__icontains=query) |
        Q(email__icontains=query)
    ).exclude(id__in=friend_ids)[:10]
    
    # Check for pending friend requests
    pending_requests = FriendRequest.objects.filter(
        Q(sender=request.user) | Q(receiver=request.user),
        status='pending'
    )
    
    pending_user_ids = set()
    for req in pending_requests:
        if req.sender == request.user:
            pending_user_ids.add(req.receiver.id)
        else:
            pending_user_ids.add(req.sender.id)
    
    users_data = []
    for user in users:
        user_data = {
            'id': user.id,
            'username': user.username,
            'full_name': user.full_name,
            'profile_picture': user.profile_picture.url if user.profile_picture else None,
            'is_online': user.is_online,
            'can_send_request': user.id not in pending_user_ids
        }
        users_data.append(user_data)
    
    return JsonResponse({'users': users_data})


@require_http_methods(["GET"])
def search_users_ajax(request):
    query = request.GET.get('q', '')
    if len(query) < 2:
        return JsonResponse({'users': []})
    
    users = User.objects.filter(
        Q(username__icontains=query) | Q(first_name__icontains=query) | Q(last_name__icontains=query)
    ).exclude(id=request.user.id)[:10]
    
    users_data = []
    for user in users:
        users_data.append({
            'id': user.id,
            'username': user.username,
            'full_name': user.get_full_name() or user.username,
            'email': user.email,
            'profile_picture': user.profile_picture.url if user.profile_picture else None
        })
    
    return JsonResponse({'users': users_data})


# New API endpoints for enhanced features
@login_required
@require_http_methods(["POST"])
def update_profile_api(request):
    """API endpoint to update user profile"""
    try:
        user = request.user
        
        # Update basic fields
        if 'first_name' in request.POST:
            user.first_name = request.POST['first_name']
        if 'last_name' in request.POST:
            user.last_name = request.POST['last_name']
        if 'email' in request.POST:
            user.email = request.POST['email']
        
        # Update bio if it exists in the model
        if hasattr(user, 'bio') and 'bio' in request.POST:
            user.bio = request.POST['bio']
        
        user.save()
        
        return JsonResponse({
            'success': True,
            'message': 'Profile updated successfully',
            'user': {
                'id': user.id,
                'username': user.username,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'email': user.email,
                'full_name': user.get_full_name(),
                'bio': getattr(user, 'bio', '')
            }
        })
        
    except Exception as e:
        return JsonResponse({
            'success': False,
            'error': str(e)
        }, status=500)


@login_required
@require_http_methods(["POST"])
def upload_avatar_api(request):
    """API endpoint to upload user avatar"""
    try:
        if 'avatar' not in request.FILES:
            return JsonResponse({
                'success': False,
                'error': 'No avatar file provided'
            }, status=400)
        
        user = request.user
        avatar_file = request.FILES['avatar']
        
        # Validate file type
        allowed_types = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
        if avatar_file.content_type not in allowed_types:
            return JsonResponse({
                'success': False,
                'error': 'Invalid file type. Please upload a JPEG, PNG, GIF, or WebP image.'
            }, status=400)
        
        # Validate file size (max 5MB)
        if avatar_file.size > 5 * 1024 * 1024:
            return JsonResponse({
                'success': False,
                'error': 'File too large. Please upload an image smaller than 5MB.'
            }, status=400)
        
        # Save the avatar
        user.profile_picture = avatar_file
        user.save()
        
        return JsonResponse({
            'success': True,
            'message': 'Avatar updated successfully',
            'avatar_url': user.profile_picture.url
        })
        
    except Exception as e:
        return JsonResponse({
            'success': False,
            'error': str(e)
        }, status=500)


@login_required
@require_http_methods(["POST"])
def update_status_api(request):
    """API endpoint to update user status"""
    try:
        import json
        data = json.loads(request.body)
        status_text = data.get('status', '')
        
        user = request.user
        
        # Update status if the field exists in the model
        if hasattr(user, 'status'):
            user.status = status_text
            user.save()
        
        return JsonResponse({
            'success': True,
            'message': 'Status updated successfully',
            'status': status_text
        })
        
    except Exception as e:
        return JsonResponse({
            'success': False,
            'error': str(e)
        }, status=500)


