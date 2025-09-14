from django import forms
from .models import ChatRoom, Message


class MessageForm(forms.ModelForm):
    class Meta:
        model = Message
        fields = ['content', 'message_type', 'file', 'reply_to']
        widgets = {
            'content': forms.Textarea(attrs={
                'class': 'form-control',
                'rows': 1,
                'placeholder': 'Type a message...',
                'id': 'message-input'
            }),
            'message_type': forms.HiddenInput(),
            'file': forms.FileInput(attrs={
                'class': 'form-control',
                'accept': 'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt',
                'style': 'display: none;'
            }),
            'reply_to': forms.HiddenInput(),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['content'].required = False
        self.fields['file'].required = False

    def clean(self):
        cleaned_data = super().clean()
        content = cleaned_data.get('content')
        file = cleaned_data.get('file')
        
        if not content and not file:
            raise forms.ValidationError("Message must have either content or a file.")
        
        return cleaned_data


class ChatRoomForm(forms.ModelForm):
    participants = forms.ModelMultipleChoiceField(
        queryset=None,
        widget=forms.CheckboxSelectMultiple(attrs={'class': 'form-check-input'}),
        required=False
    )

    class Meta:
        model = ChatRoom
        fields = ['name', 'description', 'room_type', 'participants']
        widgets = {
            'name': forms.TextInput(attrs={
                'class': 'form-control',
                'placeholder': 'Group name'
            }),
            'description': forms.Textarea(attrs={
                'class': 'form-control',
                'rows': 3,
                'placeholder': 'Group description (optional)'
            }),
            'room_type': forms.HiddenInput(),
        }

    def __init__(self, user=None, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if user:
            from django.contrib.auth import get_user_model
            User = get_user_model()
            self.fields['participants'].queryset = User.objects.exclude(id=user.id)


class SearchForm(forms.Form):
    query = forms.CharField(
        max_length=255,
        widget=forms.TextInput(attrs={
            'class': 'form-control',
            'placeholder': 'Search messages...',
            'id': 'search-input'
        })
    )
