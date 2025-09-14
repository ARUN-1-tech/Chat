from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, UserStatus, Contact


class CustomUserAdmin(UserAdmin):
    model = User
    list_display = ['email', 'username', 'first_name', 'last_name', 'is_online', 'last_seen', 'is_staff']
    list_filter = ['is_staff', 'is_superuser', 'is_active', 'is_online', 'date_joined']
    fieldsets = UserAdmin.fieldsets + (
        ('Additional Info', {
            'fields': ('phone_number', 'profile_picture', 'bio', 'is_online', 'last_seen')
        }),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Additional Info', {
            'fields': ('email', 'phone_number', 'profile_picture', 'bio')
        }),
    )
    search_fields = ['email', 'username', 'first_name', 'last_name']
    ordering = ['email']


@admin.register(UserStatus)
class UserStatusAdmin(admin.ModelAdmin):
    list_display = ['user', 'status', 'custom_message', 'updated_at']
    list_filter = ['status', 'updated_at']
    search_fields = ['user__username', 'user__email']


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = ['owner', 'contact', 'nickname', 'is_blocked', 'created_at']
    list_filter = ['is_blocked', 'created_at']
    search_fields = ['owner__username', 'contact__username', 'nickname']


admin.site.register(User, CustomUserAdmin)
