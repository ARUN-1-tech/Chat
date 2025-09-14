from django.urls import path
from . import views

urlpatterns = [
    # Web views
    path('register/', views.register_view, name='register'),
    path('login/', views.login_view, name='login'),
    path('logout/', views.logout_view, name='logout'),
    path('profile/', views.profile_view, name='profile'),
    
    # Friend system URLs
    path('send-friend-request/', views.send_friend_request, name='send_friend_request'),
    path('respond-friend-request/<int:request_id>/', views.respond_friend_request, name='respond_friend_request'),
    path('friend-requests/', views.get_friend_requests, name='get_friend_requests'),
    path('friends/', views.get_friends, name='get_friends'),
    path('search-users/', views.search_users_for_friends, name='search_users_for_friends'),
    path('search-users-ajax/', views.search_users_ajax, name='search_users_ajax'),
    path('search/', views.search_users_ajax, name='search_users'),
    
    # Enhanced profile API endpoints
    path('update-profile/', views.update_profile_api, name='update_profile_api'),
    path('upload-avatar/', views.upload_avatar_api, name='upload_avatar_api'),
    path('update-status/', views.update_status_api, name='update_status_api'),
]
