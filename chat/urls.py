from django.urls import path
from . import views
from . import group_views
from . import advanced_features

urlpatterns = [
    # Chat endpoints (using traditional Django views with JSON responses)
    path('rooms/', views.get_chat_rooms, name='chat_rooms_list'),
    path('room/<uuid:room_id>/', views.chat_room_detail, name='chat_room_detail'),
    path('create-private-chat/', views.create_private_chat, name='create_private_chat'),
    path('room/<uuid:room_id>/messages/', views.room_messages, name='room_messages'),
    path('rooms/<uuid:room_id>/send/', views.send_message, name='send_message'),
    path('messages/<uuid:message_id>/edit/', views.edit_message, name='edit_message'),
    path('messages/<uuid:message_id>/delete/', views.delete_message, name='delete_message'),
    path('messages/<uuid:message_id>/react/', views.add_reaction, name='add_reaction'),
    path('messages/<uuid:message_id>/unreact/', views.remove_reaction, name='remove_reaction'),
    path('rooms/<uuid:room_id>/typing/', views.update_typing_status, name='typing_status'),
    path('rooms/<uuid:room_id>/search/', views.search_messages, name='search_messages'),
    path('upload/', views.upload_file, name='upload_file'),
    
    # Group chat endpoints
    path('create-group/', group_views.create_group_chat, name='create_group'),
    path('groups/<uuid:room_id>/add-participant/', group_views.add_participant, name='add_participant'),
    path('groups/<uuid:room_id>/remove-participant/', group_views.remove_participant, name='remove_participant'),
    path('groups/<uuid:room_id>/leave/', group_views.leave_group, name='leave_group'),
    path('groups/<uuid:room_id>/info/', group_views.get_group_info, name='group_info'),
    path('groups/<uuid:room_id>/update/', group_views.update_group_info, name='update_group'),
    
    
    # Advanced WhatsApp features
    path('rooms/<uuid:room_id>/mark-read/', advanced_features.mark_messages_read, name='mark_messages_read'),
    path('rooms/<uuid:room_id>/archive/', advanced_features.archive_chat, name='archive_chat'),
    path('rooms/<uuid:room_id>/mute/', advanced_features.mute_chat, name='mute_chat'),
    path('rooms/<uuid:room_id>/clear/', advanced_features.clear_chat, name='clear_chat'),
    path('rooms/<uuid:room_id>/export/', advanced_features.export_chat, name='export_chat'),
    path('rooms/<uuid:room_id>/media/', advanced_features.get_media_files, name='get_media_files'),
    path('rooms/<uuid:room_id>/stats/', advanced_features.get_chat_statistics, name='get_chat_statistics'),
    path('messages/<uuid:message_id>/pin/', advanced_features.pin_message, name='pin_message'),
    path('messages/<uuid:message_id>/info/', advanced_features.get_message_info, name='get_message_info'),
    path('messages/<uuid:message_id>/report/', advanced_features.report_message, name='report_message'),
    path('online-users/', advanced_features.get_online_users, name='get_online_users'),

    # User data endpoints
    path('current-user/', views.get_current_user, name='get_current_user'),
    
    # Web views
    path('', views.chat_home, name='chat_home'),
    path('room/<uuid:room_id>/', views.chat_room, name='chat_room'),
]
