#!/usr/bin/env python3
"""
Quick deployment script for Heroku
Run this script to prepare your Django app for Heroku deployment
"""

import os
import subprocess
import sys

def run_command(command, description):
    """Run a command and handle errors"""
    print(f"🔄 {description}...")
    try:
        result = subprocess.run(command, shell=True, check=True, capture_output=True, text=True)
        print(f"✅ {description} completed successfully")
        return result.stdout
    except subprocess.CalledProcessError as e:
        print(f"❌ Error in {description}: {e.stderr}")
        return None

def create_heroku_files():
    """Create necessary files for Heroku deployment"""
    
    # Create Procfile
    procfile_content = """web: gunicorn messageapp.wsgi --log-file -
worker: python manage.py runworker"""
    
    with open('Procfile', 'w') as f:
        f.write(procfile_content)
    print("✅ Created Procfile")
    
    # Create runtime.txt
    runtime_content = "python-3.10.0"
    with open('runtime.txt', 'w') as f:
        f.write(runtime_content)
    print("✅ Created runtime.txt")
    
    # Update requirements.txt
    requirements = """Django>=3.2,<4.0
djangorestframework>=3.12.0
channels>=3.0.0
channels-redis>=3.3.0
redis>=4.0.0
Pillow>=8.0.0
django-cors-headers>=3.10.0
python-decouple>=3.6
whitenoise>=6.0.0
gunicorn>=20.0.0
psycopg2-binary>=2.8.0
django-extensions>=3.1.0
celery>=5.2.0
django-storages>=1.12.0
boto3>=1.20.0
dj-database-url>=0.5.0"""
    
    with open('requirements.txt', 'w') as f:
        f.write(requirements)
    print("✅ Updated requirements.txt")

def update_settings():
    """Update settings for production"""
    
    settings_content = '''
import os
import dj_database_url
from decouple import config

# ... existing settings ...

# Database
DATABASES = {
    'default': dj_database_url.parse(config('DATABASE_URL', default='sqlite:///db.sqlite3'))
}

# Static files
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(BASE_DIR, 'staticfiles')
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

# Media files
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(BASE_DIR, 'media')

# Security
SECRET_KEY = config('SECRET_KEY', default='your-secret-key-here')
DEBUG = config('DEBUG', default=False, cast=bool)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='localhost,127.0.0.1').split(',')

# CORS
CORS_ALLOWED_ORIGINS = [
    "https://your-app-name.herokuapp.com",
]

# Redis for channels
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            "hosts": [config('REDIS_URL', default='redis://localhost:6379/0')],
        },
    },
}

# Add whitenoise middleware
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',  # Add this
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]
'''
    
    with open('settings_heroku.py', 'w') as f:
        f.write(settings_content)
    print("✅ Created settings_heroku.py")

def main():
    """Main deployment preparation function"""
    print("🚀 Preparing Django Chat App for Heroku Deployment")
    print("=" * 50)
    
    # Check if we're in a Django project
    if not os.path.exists('manage.py'):
        print("❌ Error: This doesn't appear to be a Django project directory")
        print("Please run this script from your Django project root directory")
        sys.exit(1)
    
    # Create necessary files
    create_heroku_files()
    update_settings()
    
    print("\n📋 Next Steps:")
    print("1. Install Heroku CLI: https://devcenter.heroku.com/articles/heroku-cli")
    print("2. Login to Heroku: heroku login")
    print("3. Create Heroku app: heroku create your-app-name")
    print("4. Add PostgreSQL: heroku addons:create heroku-postgresql:hobby-dev")
    print("5. Add Redis: heroku addons:create heroku-redis:hobby-dev")
    print("6. Set environment variables:")
    print("   heroku config:set SECRET_KEY=your-secret-key")
    print("   heroku config:set DEBUG=False")
    print("   heroku config:set ALLOWED_HOSTS=your-app-name.herokuapp.com")
    print("7. Deploy: git push heroku main")
    print("8. Migrate: heroku run python manage.py migrate")
    print("9. Create superuser: heroku run python manage.py createsuperuser")
    print("10. Access your app: https://your-app-name.herokuapp.com")
    
    print("\n🎉 Your app is ready for Heroku deployment!")
    print("📱 It will also work as a PWA on mobile devices!")

if __name__ == "__main__":
    main()
