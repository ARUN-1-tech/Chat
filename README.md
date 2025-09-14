# MessageApp - WhatsApp-like Messaging Application

A modern, feature-rich messaging application built with Django and WebSockets, designed with a mobile-first approach and WhatsApp-inspired UI.

## Features

### Core Messaging
- **Real-time messaging** with WebSocket support
- **Private and group chats**
- **Message status indicators** (sent, delivered, read)
- **Typing indicators**
- **Message reactions** with emoji support
- **Reply to messages**
- **Message search** functionality

### File Sharing
- **Image sharing** with automatic thumbnail generation
- **Document sharing** (PDF, DOC, TXT)
- **Audio and video file support**
- **File size validation** and compression

### User Management
- **User authentication** (register, login, logout)
- **User profiles** with avatars
- **Online/offline status** and last seen
- **Contact management**
- **User search**

### Group Features
- **Create group chats**
- **Add/remove participants**
- **Group admin controls**
- **Group info and settings**

### UI/UX
- **Mobile-first responsive design**
- **WhatsApp-inspired interface**
- **Dark/light theme support**
- **Toast notifications**
- **Loading states and animations**

## Technology Stack

- **Backend**: Django 4.2, Django REST Framework
- **Real-time**: Django Channels, WebSockets, Redis
- **Database**: SQLite (development), PostgreSQL (production)
- **Frontend**: Vanilla JavaScript, CSS3
- **File Storage**: Django default (local), AWS S3 (production)
- **Authentication**: Django Auth, Token Authentication

## Installation

### Prerequisites
- Python 3.8+
- Redis server
- Node.js (optional, for additional tooling)

### Setup

1. **Clone the repository**
```bash
git clone <repository-url>
cd messageapp
```

2. **Create virtual environment**
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. **Install dependencies**
```bash
pip install -r requirements.txt
```

4. **Environment configuration**
```bash
cp .env.example .env
# Edit .env file with your settings
```

5. **Database setup**
```bash
python manage.py makemigrations
python manage.py migrate
python manage.py createsuperuser
```

6. **Start Redis server**
```bash
redis-server
```

7. **Run the development server**
```bash
python manage.py runserver
```

8. **Access the application**
- Open http://localhost:8000 in your browser
- Register a new account or login

## API Endpoints

### Authentication
- `POST /api/auth/register/` - User registration
- `POST /api/auth/login/` - User login
- `POST /api/auth/logout/` - User logout
- `GET/PATCH /api/auth/profile/` - User profile
- `GET /api/auth/search/` - Search users

### Chat Rooms
- `GET /api/chat/api/rooms/` - List chat rooms
- `POST /api/chat/api/create-private-chat/` - Create private chat
- `POST /api/chat/api/create-group/` - Create group chat
- `GET /api/chat/api/rooms/{id}/` - Get room details

### Messages
- `GET /api/chat/api/rooms/{id}/messages/` - List messages
- `POST /api/chat/api/rooms/{id}/messages/` - Send message
- `PATCH /api/chat/api/messages/{id}/` - Edit message
- `DELETE /api/chat/api/messages/{id}/` - Delete message

### File Upload
- `POST /api/chat/api/upload/` - Upload file

### Group Management
- `POST /api/chat/api/groups/{id}/add-participant/` - Add participant
- `POST /api/chat/api/groups/{id}/remove-participant/` - Remove participant
- `POST /api/chat/api/groups/{id}/leave/` - Leave group

## WebSocket Events

### Client to Server
```javascript
// Send message
{
  "type": "chat_message",
  "message": "Hello world",
  "message_type": "text",
  "reply_to": "message-id" // optional
}

// Typing status
{
  "type": "typing",
  "is_typing": true
}

// Message reaction
{
  "type": "reaction",
  "message_id": "message-id",
  "reaction": "👍",
  "action": "add" // or "remove"
}
```

### Server to Client
```javascript
// New message
{
  "type": "chat_message",
  "message": { /* message object */ }
}

// Typing status
{
  "type": "typing_status",
  "user_id": "user-id",
  "username": "username",
  "is_typing": true
}

// User status
{
  "type": "user_status",
  "user_id": "user-id",
  "username": "username",
  "status": "joined" // or "left"
}
```

## Project Structure

```
messageapp/
├── messageapp/          # Django project settings
├── accounts/            # User authentication app
├── chat/               # Chat functionality app
├── static/             # Static files (CSS, JS, images)
├── templates/          # HTML templates
├── media/              # User uploaded files
├── requirements.txt    # Python dependencies
└── manage.py          # Django management script
```

## Deployment

### Production Settings

1. **Environment variables**
```bash
SECRET_KEY=your-production-secret-key
DEBUG=False
ALLOWED_HOSTS=yourdomain.com
DATABASE_URL=postgres://user:pass@host:port/dbname
REDIS_URL=redis://host:port/db
```

2. **Database migration**
```bash
python manage.py migrate
python manage.py collectstatic
```

3. **Web server**
Use Gunicorn with Nginx for production:
```bash
gunicorn messageapp.asgi:application -k uvicorn.workers.UvicornWorker
```

### Docker Deployment

```dockerfile
# Dockerfile example
FROM python:3.9
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["gunicorn", "messageapp.asgi:application", "-k", "uvicorn.workers.UvicornWorker"]
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support, email support@messageapp.com or create an issue on GitHub.

## Roadmap

- [ ] Voice messages
- [ ] Video calls
- [ ] Message encryption
- [ ] Push notifications
- [ ] Desktop application
- [ ] Message backup/export
- [ ] Advanced group permissions
- [ ] Message scheduling
- [ ] Bot integration
- [ ] Multi-language support
