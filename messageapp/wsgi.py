"""
WSGI config for messageapp project.
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'messageapp.settings')

application = get_wsgi_application()
