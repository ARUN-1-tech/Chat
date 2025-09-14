// Modern WhatsApp-like Chat Application

class WhatsAppChat {
    constructor() {
        this.currentRoom = null;
        this.currentUser = null;
        this.socket = null;
        this.typingTimer = null;
        this.isTyping = false;
        this.messages = new Map();
        this.chatRooms = new Map();
        
        this.init();
    }

    async init() {
        try {
            // Get current user info from the page
            const userDataElement = document.getElementById('user-data');
            if (userDataElement) {
                this.currentUser = JSON.parse(userDataElement.textContent);
                this.updateUserInfo();
            }

            // Load chat rooms
            await this.loadChatRooms();

            // Setup event listeners
            this.setupEventListeners();

            // Auto-resize message input
            this.setupMessageInput();

        } catch (error) {
            console.error('Initialization error:', error);
            this.showToast('Failed to initialize chat', 'error');
        }
    }

    updateUserInfo() {
        const userAvatar = document.getElementById('user-avatar');
        const userName = document.getElementById('user-name');
        
        if (this.currentUser) {
            if (this.currentUser.profile_picture) {
                userAvatar.innerHTML = `<img src="${this.currentUser.profile_picture}" alt="Profile">`;
            } else {
                const initials = this.getInitials(this.currentUser.first_name, this.currentUser.last_name);
                userAvatar.innerHTML = initials || '<i class="fas fa-user"></i>';
            }
            
            const fullName = `${this.currentUser.first_name} ${this.currentUser.last_name}`.trim();
            userName.textContent = fullName || this.currentUser.username;
        }
    }

    getInitials(firstName, lastName) {
        const first = firstName ? firstName.charAt(0).toUpperCase() : '';
        const last = lastName ? lastName.charAt(0).toUpperCase() : '';
        return first + last;
    }

    async loadChatRooms() {
        try {
            const response = await api.getChatRooms();
            const rooms = response.rooms || [];
            
            this.chatRooms.clear();
            rooms.forEach(room => {
                this.chatRooms.set(room.id, room);
            });
            
            this.renderChatList(rooms);
        } catch (error) {
            console.error('Error loading chat rooms:', error);
        }
    }

    renderChatList(rooms) {
        const chatList = document.getElementById('chat-list');
        
        if (rooms.length === 0) {
            chatList.innerHTML = `
                <div class="welcome-message">
                    <i class="fas fa-comments welcome-icon"></i>
                    <h3>Welcome to WhatsApp Clone</h3>
                    <p>Start a conversation by clicking the new chat button</p>
                </div>
            `;
            return;
        }

        chatList.innerHTML = rooms.map(room => this.renderChatItem(room)).join('');
    }

    renderChatItem(room) {
        const lastMessageTime = room.last_message_time ? 
            this.formatTime(new Date(room.last_message_time)) : '';
        
        const unreadBadge = room.unread_count > 0 ? 
            `<span class="unread-count">${room.unread_count}</span>` : '';

        return `
            <div class="chat-item" data-room-id="${room.id}" onclick="chatApp.selectRoom('${room.id}')">
                <div class="chat-avatar">
                    ${this.getInitials(room.name, '') || '<i class="fas fa-user"></i>'}
                </div>
                <div class="chat-content">
                    <div class="chat-header-info">
                        <span class="chat-name">${room.name}</span>
                        <span class="chat-time">${lastMessageTime}</span>
                    </div>
                    <div class="chat-meta">
                        <span class="chat-preview">Click to start chatting</span>
                        ${unreadBadge}
                    </div>
                </div>
            </div>
        `;
    }

    async selectRoom(roomId) {
        try {
            // Update UI
            document.querySelectorAll('.chat-item').forEach(item => {
                item.classList.remove('active');
            });
            document.querySelector(`[data-room-id="${roomId}"]`)?.classList.add('active');

            // Get room details
            const room = await api.getChatRoom(roomId);
            this.currentRoom = room;

            // Show chat interface
            this.showChatInterface(room);

            // Load messages
            await this.loadMessages(roomId);

            // Connect WebSocket
            this.connectWebSocket(roomId);

        } catch (error) {
            console.error('Error selecting room:', error);
            this.showToast('Failed to load chat', 'error');
        }
    }

    showChatInterface(room) {
        // Hide welcome screen
        document.getElementById('welcome-screen').style.display = 'none';
        
        // Show chat elements
        document.getElementById('chat-header').style.display = 'flex';
        document.getElementById('messages-container').style.display = 'flex';
        document.getElementById('message-input-area').style.display = 'block';

        // Update chat header
        document.getElementById('chat-name').textContent = room.name;
        document.getElementById('chat-status').textContent = 'Online';
        
        const chatAvatar = document.getElementById('chat-avatar');
        chatAvatar.innerHTML = this.getInitials(room.name, '') || '<i class="fas fa-user"></i>';
    }

    async loadMessages(roomId) {
        try {
            const response = await api.getMessages(roomId);
            const messages = response.messages || [];
            
            this.messages.set(roomId, messages);
            this.renderMessages(messages);

        } catch (error) {
            console.error('Error loading messages:', error);
        }
    }

    renderMessages(messages) {
        const container = document.getElementById('messages-container');
        container.innerHTML = messages.map(message => this.renderMessage(message)).join('');
        this.scrollToBottom(container);
    }

    renderMessage(message) {
        const isSent = message.sender.id === this.currentUser.id;
        const time = this.formatTime(new Date(message.created_at));
        
        let statusIcon = '';
        if (isSent) {
            statusIcon = '<i class="fas fa-check status-sent"></i>';
        }

        return `
            <div class="message ${isSent ? 'sent' : 'received'}" data-message-id="${message.id}">
                <div class="message-bubble">
                    <div class="message-content">${this.escapeHtml(message.content)}</div>
                    <div class="message-meta">
                        <span class="message-time">${time}</span>
                        <span class="message-status">${statusIcon}</span>
                    </div>
                </div>
            </div>
        `;
    }

    setupEventListeners() {
        // New chat button
        document.getElementById('new-chat-btn')?.addEventListener('click', () => {
            this.showNewChatModal();
        });

        // Close modal
        document.getElementById('close-modal-btn')?.addEventListener('click', () => {
            this.hideNewChatModal();
        });

        // User search
        const userSearchInput = document.getElementById('user-search-input');
        if (userSearchInput) {
            userSearchInput.addEventListener('input', this.debounce((e) => {
                this.searchUsers(e.target.value);
            }, 300));
        }

        // Message form
        const messageForm = document.getElementById('message-form');
        if (messageForm) {
            messageForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.sendMessage();
            });
        }

        // Attach button
        document.getElementById('attach-btn')?.addEventListener('click', () => {
            document.getElementById('file-input-hidden').click();
        });

        // File input
        document.getElementById('file-input-hidden')?.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFileUpload(e.target.files[0]);
            }
        });

        // Chat search
        document.getElementById('chat-search')?.addEventListener('input', (e) => {
            this.filterChats(e.target.value);
        });

        // Emoji button
        document.getElementById('emoji-btn')?.addEventListener('click', () => {
            this.toggleEmojiPicker();
        });

        // Emoji picker
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('emoji')) {
                this.insertEmoji(e.target.dataset.emoji);
            }
        });
    }

    setupMessageInput() {
        const messageInput = document.getElementById('message-input');
        const sendBtn = document.getElementById('send-btn');
        
        if (messageInput && sendBtn) {
            messageInput.addEventListener('input', () => {
                // Auto-resize
                messageInput.style.height = 'auto';
                messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
                
                // Enable/disable send button
                sendBtn.disabled = !messageInput.value.trim();
                
                // Handle typing status
                this.handleTyping();
            });

            messageInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.sendMessage();
                }
            });
        }
    }

    async sendMessage() {
        const messageInput = document.getElementById('message-input');
        const content = messageInput.value.trim();
        
        if (!content || !this.currentRoom) return;

        try {
            const messageData = { content };
            const response = await api.sendMessage(this.currentRoom.id, messageData);
            
            // Clear input
            messageInput.value = '';
            messageInput.style.height = 'auto';
            document.getElementById('send-btn').disabled = true;
            
            // Add message to UI
            this.addMessageToUI(response);
            
        } catch (error) {
            console.error('Error sending message:', error);
            this.showToast('Failed to send message', 'error');
        }
    }

    toggleEmojiPicker() {
        const emojiPicker = document.getElementById('emoji-picker');
        if (emojiPicker) {
            emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'block' : 'none';
        }
    }

    insertEmoji(emoji) {
        const messageInput = document.getElementById('message-input');
        if (messageInput) {
            const cursorPos = messageInput.selectionStart;
            const textBefore = messageInput.value.substring(0, cursorPos);
            const textAfter = messageInput.value.substring(messageInput.selectionEnd);
            
            messageInput.value = textBefore + emoji + textAfter;
            messageInput.focus();
            messageInput.setSelectionRange(cursorPos + emoji.length, cursorPos + emoji.length);
            
            // Trigger input event to update send button state
            messageInput.dispatchEvent(new Event('input'));
        }
        
        // Hide emoji picker
        document.getElementById('emoji-picker').style.display = 'none';
    }

    addMessageToUI(message) {
        const container = document.getElementById('messages-container');
        const messageHtml = this.renderMessage(message);
        container.insertAdjacentHTML('beforeend', messageHtml);
        this.scrollToBottom(container);
    }

    showNewChatModal() {
        document.getElementById('new-chat-modal').style.display = 'flex';
        document.getElementById('user-search-input').focus();
    }

    hideNewChatModal() {
        document.getElementById('new-chat-modal').style.display = 'none';
        document.getElementById('user-search-input').value = '';
        document.getElementById('user-search-results').innerHTML = '';
    }

    async searchUsers(query) {
        if (query.length < 2) {
            document.getElementById('user-search-results').innerHTML = '';
            return;
        }

        try {
            const response = await api.searchUsers(query);
            const users = response.users || [];
            this.renderSearchResults(users);
        } catch (error) {
            console.error('Error searching users:', error);
        }
    }

    renderSearchResults(users) {
        const resultsContainer = document.getElementById('user-search-results');
        
        if (users.length === 0) {
            resultsContainer.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 20px;">No users found</p>';
            return;
        }

        resultsContainer.innerHTML = users.map(user => `
            <div class="contact-item" onclick="chatApp.startChat('${user.id}')">
                <div class="contact-avatar">
                    ${this.getInitials(user.first_name, user.last_name) || '<i class="fas fa-user"></i>'}
                </div>
                <div class="contact-info">
                    <h4>${user.first_name} ${user.last_name}</h4>
                    <p>${user.email}</p>
                </div>
            </div>
        `).join('');
    }

    async startChat(userId) {
        try {
            const response = await api.createPrivateChat(userId);
            this.hideNewChatModal();
            await this.loadChatRooms();
            this.selectRoom(response.id);
        } catch (error) {
            console.error('Error starting chat:', error);
            this.showToast('Failed to start chat', 'error');
        }
    }

    connectWebSocket(roomId) {
        if (this.socket) {
            this.socket.close();
        }

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/chat/${roomId}/`;

        this.socket = new WebSocket(wsUrl);

        this.socket.onopen = () => {
            console.log('WebSocket connected');
        };

        this.socket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.handleWebSocketMessage(data);
        };

        this.socket.onclose = () => {
            console.log('WebSocket disconnected');
            setTimeout(() => {
                if (this.currentRoom && this.currentRoom.id === roomId) {
                    this.connectWebSocket(roomId);
                }
            }, 3000);
        };

        this.socket.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    }

    handleWebSocketMessage(data) {
        switch (data.type) {
            case 'chat_message':
                this.addMessageToUI(data.message);
                break;
            case 'typing_status':
                this.handleTypingStatus(data);
                break;
        }
    }

    handleTyping() {
        if (!this.currentRoom) return;

        if (!this.isTyping) {
            this.isTyping = true;
            api.updateTypingStatus(this.currentRoom.id, true);
        }

        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => {
            this.isTyping = false;
            api.updateTypingStatus(this.currentRoom.id, false);
        }, 1000);
    }

    handleTypingStatus(data) {
        const typingIndicator = document.getElementById('typing-indicator');
        if (data.is_typing && data.user_id !== this.currentUser.id) {
            document.getElementById('typing-text').textContent = `${data.username} is typing`;
            typingIndicator.style.display = 'flex';
        } else {
            typingIndicator.style.display = 'none';
        }
    }

    filterChats(query) {
        const chatItems = document.querySelectorAll('.chat-item');
        chatItems.forEach(item => {
            const chatName = item.querySelector('.chat-name').textContent.toLowerCase();
            if (chatName.includes(query.toLowerCase())) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    }

    // Utility methods
    formatTime(date) {
        const now = new Date();
        const diff = now - date;
        
        if (diff < 24 * 60 * 60 * 1000) {
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } else if (diff < 7 * 24 * 60 * 60 * 1000) {
            return date.toLocaleDateString([], { weekday: 'short' });
        } else {
            return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    scrollToBottom(container) {
        container.scrollTop = container.scrollHeight;
    }

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    showToast(message, type = 'info') {
        // Simple toast notification
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: var(--whatsapp-green);
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            z-index: 10000;
            box-shadow: var(--shadow);
        `;
        
        if (type === 'error') {
            toast.style.background = '#dc3545';
        }
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
}

// Initialize the chat application
let chatApp;
document.addEventListener('DOMContentLoaded', () => {
    chatApp = new WhatsAppChat();
});
