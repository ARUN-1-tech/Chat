from rest_framework import generics, status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from .models import ChatRoom, Message
from .serializers import ChatRoomSerializer
from accounts.serializers import UserSerializer

User = get_user_model()


@api_view(['POST'])
def create_group_chat(request):
    """Create a new group chat"""
    name = request.data.get('name')
    description = request.data.get('description', '')
    participant_ids = request.data.get('participants', [])
    
    if not name:
        return Response({'error': 'Group name is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    if len(participant_ids) < 1:
        return Response({'error': 'At least one participant is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        # Create group chat
        room = ChatRoom.objects.create(
            name=name,
            description=description,
            room_type='group',
            admin=request.user
        )
        
        # Add creator and participants
        room.participants.add(request.user)
        
        # Add other participants
        for participant_id in participant_ids:
            try:
                user = User.objects.get(id=participant_id)
                room.participants.add(user)
            except User.DoesNotExist:
                continue
        
        # Create system message
        Message.objects.create(
            room=room,
            sender=request.user,
            content=f"{request.user.username} created the group",
            message_type='system'
        )
        
        serializer = ChatRoomSerializer(room, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)
        
    except Exception as e:
        return Response({'error': 'Failed to create group'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
def add_participant(request, room_id):
    """Add participant to group chat"""
    try:
        room = ChatRoom.objects.get(id=room_id, room_type='group')
        
        # Check if user is admin or participant
        if request.user != room.admin and request.user not in room.participants.all():
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'error': 'user_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        user = get_object_or_404(User, id=user_id)
        
        if user in room.participants.all():
            return Response({'error': 'User is already a participant'}, status=status.HTTP_400_BAD_REQUEST)
        
        room.participants.add(user)
        
        # Create system message
        Message.objects.create(
            room=room,
            sender=request.user,
            content=f"{request.user.username} added {user.username}",
            message_type='system'
        )
        
        return Response({'message': 'Participant added successfully'}, status=status.HTTP_200_OK)
        
    except ChatRoom.DoesNotExist:
        return Response({'error': 'Group not found'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
def remove_participant(request, room_id):
    """Remove participant from group chat"""
    try:
        room = ChatRoom.objects.get(id=room_id, room_type='group')
        
        # Only admin can remove participants
        if request.user != room.admin:
            return Response({'error': 'Only admin can remove participants'}, status=status.HTTP_403_FORBIDDEN)
        
        user_id = request.data.get('user_id')
        if not user_id:
            return Response({'error': 'user_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        user = get_object_or_404(User, id=user_id)
        
        if user not in room.participants.all():
            return Response({'error': 'User is not a participant'}, status=status.HTTP_400_BAD_REQUEST)
        
        if user == room.admin:
            return Response({'error': 'Cannot remove admin'}, status=status.HTTP_400_BAD_REQUEST)
        
        room.participants.remove(user)
        
        # Create system message
        Message.objects.create(
            room=room,
            sender=request.user,
            content=f"{request.user.username} removed {user.username}",
            message_type='system'
        )
        
        return Response({'message': 'Participant removed successfully'}, status=status.HTTP_200_OK)
        
    except ChatRoom.DoesNotExist:
        return Response({'error': 'Group not found'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
def leave_group(request, room_id):
    """Leave group chat"""
    try:
        room = ChatRoom.objects.get(id=room_id, room_type='group')
        
        if request.user not in room.participants.all():
            return Response({'error': 'You are not a participant'}, status=status.HTTP_400_BAD_REQUEST)
        
        if request.user == room.admin:
            # If admin is leaving, transfer admin to another participant
            other_participants = room.participants.exclude(id=request.user.id)
            if other_participants.exists():
                new_admin = other_participants.first()
                room.admin = new_admin
                room.save()
                
                # Create system message about admin transfer
                Message.objects.create(
                    room=room,
                    sender=request.user,
                    content=f"{new_admin.username} is now the admin",
                    message_type='system'
                )
        
        room.participants.remove(request.user)
        
        # Create system message
        Message.objects.create(
            room=room,
            sender=request.user,
            content=f"{request.user.username} left the group",
            message_type='system'
        )
        
        # If no participants left, deactivate the group
        if not room.participants.exists():
            room.is_active = False
            room.save()
        
        return Response({'message': 'Left group successfully'}, status=status.HTTP_200_OK)
        
    except ChatRoom.DoesNotExist:
        return Response({'error': 'Group not found'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['GET'])
def get_group_info(request, room_id):
    """Get group chat information"""
    try:
        room = ChatRoom.objects.get(id=room_id, room_type='group', participants=request.user)
        
        participants = room.participants.all()
        participants_data = UserSerializer(participants, many=True).data
        
        return Response({
            'id': room.id,
            'name': room.name,
            'description': room.description,
            'admin': UserSerializer(room.admin).data if room.admin else None,
            'participants': participants_data,
            'participant_count': participants.count(),
            'created_at': room.created_at,
            'room_image': room.room_image.url if room.room_image else None
        })
        
    except ChatRoom.DoesNotExist:
        return Response({'error': 'Group not found'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['PATCH'])
def update_group_info(request, room_id):
    """Update group chat information"""
    try:
        room = ChatRoom.objects.get(id=room_id, room_type='group')
        
        # Only admin can update group info
        if request.user != room.admin:
            return Response({'error': 'Only admin can update group info'}, status=status.HTTP_403_FORBIDDEN)
        
        # Update fields
        if 'name' in request.data:
            room.name = request.data['name']
        
        if 'description' in request.data:
            room.description = request.data['description']
        
        if 'room_image' in request.FILES:
            room.room_image = request.FILES['room_image']
        
        room.save()
        
        serializer = ChatRoomSerializer(room, context={'request': request})
        return Response(serializer.data)
        
    except ChatRoom.DoesNotExist:
        return Response({'error': 'Group not found'}, status=status.HTTP_404_NOT_FOUND)
