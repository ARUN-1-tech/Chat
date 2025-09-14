import os
import uuid
from django.conf import settings
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
from PIL import Image
import mimetypes


class FileHandler:
    """Handle file uploads and processing for messages"""
    
    ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
    ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg']
    ALLOWED_AUDIO_TYPES = ['audio/mp3', 'audio/wav', 'audio/ogg', 'audio/m4a']
    ALLOWED_DOCUMENT_TYPES = ['application/pdf', 'text/plain', 'application/msword', 
                             'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    
    MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
    MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10MB
    THUMBNAIL_SIZE = (300, 300)

    @classmethod
    def validate_file(cls, file):
        """Validate uploaded file"""
        if file.size > cls.MAX_FILE_SIZE:
            raise ValueError("File size exceeds maximum allowed size")
        
        mime_type, _ = mimetypes.guess_type(file.name)
        if not mime_type:
            raise ValueError("Unable to determine file type")
        
        allowed_types = (cls.ALLOWED_IMAGE_TYPES + cls.ALLOWED_VIDEO_TYPES + 
                        cls.ALLOWED_AUDIO_TYPES + cls.ALLOWED_DOCUMENT_TYPES)
        
        if mime_type not in allowed_types:
            raise ValueError("File type not allowed")
        
        return mime_type

    @classmethod
    def get_message_type(cls, mime_type):
        """Get message type based on MIME type"""
        if mime_type in cls.ALLOWED_IMAGE_TYPES:
            return 'image'
        elif mime_type in cls.ALLOWED_VIDEO_TYPES:
            return 'video'
        elif mime_type in cls.ALLOWED_AUDIO_TYPES:
            return 'audio'
        else:
            return 'file'

    @classmethod
    def process_file(cls, file, user_id):
        """Process and save uploaded file"""
        mime_type = cls.validate_file(file)
        message_type = cls.get_message_type(mime_type)
        
        # Generate unique filename
        file_extension = os.path.splitext(file.name)[1]
        unique_filename = f"{uuid.uuid4()}{file_extension}"
        
        # Save file
        file_path = f"message_files/{user_id}/{unique_filename}"
        saved_path = default_storage.save(file_path, ContentFile(file.read()))
        
        result = {
            'file_path': saved_path,
            'file_url': default_storage.url(saved_path),
            'file_name': file.name,
            'file_size': file.size,
            'message_type': message_type,
            'mime_type': mime_type
        }
        
        # Generate thumbnail for images
        if message_type == 'image':
            thumbnail_path = cls.create_thumbnail(saved_path, user_id)
            if thumbnail_path:
                result['thumbnail_path'] = thumbnail_path
                result['thumbnail_url'] = default_storage.url(thumbnail_path)
        
        return result

    @classmethod
    def create_thumbnail(cls, image_path, user_id):
        """Create thumbnail for image"""
        try:
            # Open and process image
            with default_storage.open(image_path, 'rb') as f:
                image = Image.open(f)
                image.thumbnail(cls.THUMBNAIL_SIZE, Image.Resampling.LANCZOS)
                
                # Save thumbnail
                thumbnail_filename = f"thumb_{os.path.basename(image_path)}"
                thumbnail_path = f"message_thumbnails/{user_id}/{thumbnail_filename}"
                
                # Convert to RGB if necessary (for JPEG)
                if image.mode in ('RGBA', 'LA', 'P'):
                    image = image.convert('RGB')
                
                # Save thumbnail
                from io import BytesIO
                thumb_io = BytesIO()
                image.save(thumb_io, format='JPEG', quality=85)
                thumb_io.seek(0)
                
                return default_storage.save(thumbnail_path, ContentFile(thumb_io.read()))
                
        except Exception as e:
            print(f"Error creating thumbnail: {e}")
            return None
