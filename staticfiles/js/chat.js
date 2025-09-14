// Main chat application JavaScript

class ChatApp {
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
            // Get current user info from the page (since using Django sessions)
            const userDataElement = document.getElementById('user-data');
            if (userDataElement) {
                this.currentUser = JSON.parse(userDataElement.textContent);
                this.updateUserInfo();
            }

            // Load chat rooms
            await this.loadChatRooms();

            // Setup event listeners
            this.setupEventListeners();

            // Request notification permission
            if (typeof MessageApp !== 'undefined') {
                await MessageApp.requestNotificationPermission();
            }

        } catch (error) {
            console.error('Initialization error:', error);
            if (typeof MessageApp !== 'undefined') {
                MessageApp.showToast('Failed to initialize chat', 'error');
            }
        }
    }

    updateUserInfo() {
        const userAvatar = document.getElementById('user-avatar');
        const userName = document.getElementById('user-name');
        
        if (this.currentUser.profile_picture) {
            userAvatar.innerHTML = `<img src="${this.currentUser.profile_picture}" alt="Profile">`;
        } else {
            userAvatar.innerHTML = MessageApp.getUserInitials(this.currentUser.full_name || this.currentUser.username);
        }
        
        userName.textContent = this.currentUser.full_name || this.currentUser.username;
    }

    async loadChatRooms() {
        try {
            const rooms = await api.getChatRooms();
            this.chatRooms.clear();
            
            rooms.forEach(room => {
                this.chatRooms.set(room.id, room);
            });

            this.renderChatList();
        } catch (error) {
            console.error('Error loading chat rooms:', error);
        }
    }

    renderChatList() {
        const chatList = document.getElementById('chat-list');
        const rooms = Array.from(this.chatRooms.values());

        if (rooms.length === 0) {
            chatList.innerHTML = `
                <div class="loading-placeholder">
                    <div class="loading-text">No chats yet</div>
                    <p style="font-size: 13px; color: var(--text-muted); margin-top: 8px;">
                        Start a new conversation to get started
                    </p>
                </div>
            `;
            return;
        }

        chatList.innerHTML = rooms.map(room => {
            const otherParticipant = room.other_participant;
            const displayName = room.room_type === 'private' 
                ? (otherParticipant?.full_name || otherParticipant?.username || 'Unknown')
                : room.name;
            
            const avatar = room.room_type === 'private' && otherParticipant?.profile_picture
                ? `<img src="${otherParticipant.profile_picture}" alt="Avatar">`
                : MessageApp.getUserInitials(displayName);

            const lastMessage = room.last_message 
                ? (room.last_message.content || 'File')
                : 'No messages yet';

            const time = room.last_message 
                ? MessageApp.formatTime(room.last_message.created_at)
                : '';

            const unreadBadge = room.unread_count > 0 
                ? `<div class="unread-badge">${room.unread_count}</div>`
                : '';

            return `
                <div class="chat-item" data-room-id="${room.id}">
                    <div class="chat-avatar">${avatar}</div>
                    <div class="chat-info">
                        <div class="chat-name">${MessageApp.escapeHtml(displayName)}</div>
                        <div class="chat-last-message">${MessageApp.escapeHtml(lastMessage)}</div>
                    </div>
                    <div class="chat-meta">
                        <div class="chat-time">${time}</div>
                        ${unreadBadge}
                    </div>
                </div>
            `;
        }).join('');

        // Add click listeners
        chatList.querySelectorAll('.chat-item').forEach(item => {
            item.addEventListener('click', () => {
                const roomId = item.dataset.roomId;
                this.selectChat(roomId);
            });
        });
    }

    async selectChat(roomId) {
        try {
            // Close previous WebSocket connection
            if (this.socket) {
                this.socket.close();
            }

            // Get room details
            const room = this.chatRooms.get(roomId) || await api.getChatRoom(roomId);
            this.currentRoom = room;

            // Update UI
            this.updateChatHeader(room);
            this.showChatArea();

            // Load messages
            await this.loadMessages(roomId);

            // Connect WebSocket
            this.connectWebSocket(roomId);

            // Update active chat in sidebar
            document.querySelectorAll('.chat-item').forEach(item => {
                item.classList.remove('active');
            });
            document.querySelector(`[data-room-id="${roomId}"]`)?.classList.add('active');

            // Close sidebar on mobile
            MessageApp.closeSidebarOnMobile();

        } catch (error) {
            console.error('Error selecting chat:', error);
            MessageApp.showToast('Failed to load chat', 'error');
        }
    }

    updateChatHeader(room) {
        const chatHeader = document.getElementById('chat-header');
        const chatAvatar = document.getElementById('chat-avatar');
        const chatTitle = document.getElementById('chat-title');
        const chatStatus = document.getElementById('chat-status-text');

        const otherParticipant = room.other_participant;
        const displayName = room.room_type === 'private' 
            ? (otherParticipant?.full_name || otherParticipant?.username || 'Unknown')
            : room.name;

        if (room.room_type === 'private' && otherParticipant?.profile_picture) {
            chatAvatar.innerHTML = `<img src="${otherParticipant.profile_picture}" alt="Avatar">`;
        } else {
            chatAvatar.innerHTML = MessageApp.getUserInitials(displayName);
        }

        chatTitle.textContent = displayName;
        
        if (room.room_type === 'private' && otherParticipant) {
            chatStatus.textContent = otherParticipant.is_online ? 'Online' : 
                `Last seen ${MessageApp.formatTime(otherParticipant.last_seen)}`;
        } else {
            chatStatus.textContent = `${room.participants.length} participants`;
        }

        chatHeader.style.display = 'flex';
    }

    showChatArea() {
        document.getElementById('welcome-screen').style.display = 'none';
        document.getElementById('messages-container').style.display = 'flex';
        document.getElementById('message-input-container').style.display = 'flex';
    }

    async loadMessages(roomId) {
        try {
            const response = await api.getMessages(roomId);
            const messages = response.results || response;
            
            this.messages.set(roomId, messages);
            this.renderMessages(messages);

        } catch (error) {
            console.error('Error loading messages:', error);
        }
    }

    renderMessages(messages) {
        const container = document.getElementById('messages-container');
        const wasAtBottom = MessageApp.isAtBottom(container);

        container.innerHTML = messages.map(message => this.renderMessage(message)).join('');

        if (wasAtBottom || messages.length < 20) {
            MessageApp.scrollToBottom(container, false);
        }
    }

    renderMessage(message) {
        const isSent = message.sender.id === this.currentUser.id;
        const senderName = message.sender.full_name || message.sender.username;
        const time = MessageApp.formatMessageTime(message.created_at);
        
        let statusIcon = '';
        if (isSent) {
            switch (message.status) {
                case 'sent':
                    statusIcon = '<i class="fas fa-check status-sent"></i>';
                    break;
                case 'delivered':
                    statusIcon = '<i class="fas fa-check-double status-delivered"></i>';
                    break;
                case 'read':
                    statusIcon = '<i class="fas fa-check-double status-read"></i>';
                    break;
            }
        }

        let content = MessageApp.escapeHtml(message.content);
        content = MessageApp.linkify(content);

        let replyContent = '';
        if (message.reply_to) {
            replyContent = `
                <div class="message-reply">
                    <div class="reply-author">${MessageApp.escapeHtml(message.reply_to.sender)}</div>
                    <div class="reply-content">${MessageApp.escapeHtml(message.reply_to.content)}</div>
                </div>
            `;
        }

        let fileContent = '';
        if (message.message_type !== 'text' && message.file) {
            if (message.message_type === 'image') {
                fileContent = `
                    <div class="message-image">
                        <img src="${message.file}" alt="Image" onclick="this.requestFullscreen()">
                    </div>
                `;
            } else {
                fileContent = `
                    <div class="message-file">
                        <i class="fas fa-file"></i>
                        <div class="file-info">
                            <div class="file-name">${MessageApp.escapeHtml(message.file_name || 'File')}</div>
                            <div class="file-size">${MessageApp.formatFileSize(message.file_size || 0)}</div>
                        </div>
                        <a href="${message.file}" download class="file-download">
                            <i class="fas fa-download"></i>
                        </a>
                    </div>
                `;
            }
        }

        let reactions = '';
        if (message.reactions && Object.keys(message.reactions).length > 0) {
            reactions = `
                <div class="message-reactions">
                    ${Object.entries(message.reactions).map(([emoji, users]) => 
                        `<span class="reaction" title="${users.join(', ')}">${emoji} ${users.length}</span>`
                    ).join('')}
                </div>
            `;
        }

        return `
            <div class="message ${isSent ? 'sent' : 'received'}" data-message-id="${message.id}">
                <div class="message-bubble">
                    ${replyContent}
                    ${fileContent}
                    ${content ? `<div class="message-content">${content}</div>` : ''}
                    <div class="message-meta">
                        <span class="message-time">${time}</span>
                        <span class="message-status">${statusIcon}</span>
                    </div>
                    ${reactions}
                </div>
            </div>
        `;
    }

    connectWebSocket(roomId) {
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
            // Attempt to reconnect after 3 seconds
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
                this.handleNewMessage(data.message);
                break;
            case 'typing_status':
                this.handleTypingStatus(data);
                break;
            case 'user_status':
                this.handleUserStatus(data);
                break;
            case 'message_reaction':
                this.handleMessageReaction(data);
                break;
        }
    }

    handleNewMessage(message) {
        const container = document.getElementById('messages-container');
        const wasAtBottom = MessageApp.isAtBottom(container);

        // Add message to container
        const messageHtml = this.renderMessage(message);
        container.insertAdjacentHTML('beforeend', messageHtml);

        // Scroll to bottom if user was at bottom
        if (wasAtBottom) {
            MessageApp.scrollToBottom(container);
        }

        // Show notification if message is from someone else
        if (message.sender.id !== this.currentUser.id) {
            const senderName = message.sender.full_name || message.sender.username;
            MessageApp.showNotification(`${senderName}`, {
                body: message.content || 'Sent a file',
                icon: message.sender.profile_picture
            });
            MessageApp.playNotificationSound();
        }

        // Update chat list
        this.loadChatRooms();
    }

    handleTypingStatus(data) {
        const indicator = document.getElementById('typing-indicator');
        const text = document.getElementById('typing-text');

        if (data.is_typing) {
            text.textContent = `${data.username} is typing`;
            indicator.style.display = 'flex';
        } else {
            indicator.style.display = 'none';
        }
    }

    handleUserStatus(data) {
        // Update user status in chat header if it's the current chat
        if (this.currentRoom && this.currentRoom.room_type === 'private') {
            const otherParticipant = this.currentRoom.other_participant;
            if (otherParticipant && otherParticipant.id === data.user_id) {
                const chatStatus = document.getElementById('chat-status-text');
                chatStatus.textContent = data.status === 'joined' ? 'Online' : 'Offline';
            }
        }
    }

    handleMessageReaction(data) {
        // Update reaction display for the message
        const messageElement = document.querySelector(`[data-message-id="${data.message_id}"]`);
        if (messageElement) {
            // Reload the message to show updated reactions
            // In a real app, you'd update the reactions more efficiently
            this.loadMessages(this.currentRoom.id);
        }
    }

    setupEventListeners() {
        // Message input
        const messageInput = document.getElementById('message-input');
        const sendBtn = document.getElementById('send-btn');

        messageInput.addEventListener('input', () => {
            MessageApp.autoResize(messageInput);
            
            // Enable/disable send button
            const hasContent = messageInput.value.trim().length > 0;
            sendBtn.disabled = !hasContent;

            // Handle typing status
            this.handleTyping();
        });

        messageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Send button
        sendBtn.addEventListener('click', () => {
            this.sendMessage();
        });

        // File attachment
        const attachBtn = document.getElementById('attach-btn');
        const fileInput = document.getElementById('file-input');

        attachBtn.addEventListener('click', () => {
            fileInput.click();
        });

        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFileUpload(e.target.files[0]);
            }
        });

        // New chat modal
        const newChatBtn = document.getElementById('new-chat-btn');
        const startChatBtn = document.getElementById('start-chat-btn');
        const newChatModal = document.getElementById('new-chat-modal');
        const closeModalBtn = document.getElementById('close-modal-btn');

        [newChatBtn, startChatBtn].forEach(btn => {
            btn.addEventListener('click', () => {
                newChatModal.style.display = 'flex';
            });
        });

        closeModalBtn.addEventListener('click', () => {
            newChatModal.style.display = 'none';
        });

        // User search
        const userSearchInput = document.getElementById('user-search-input');
        userSearchInput.addEventListener('input', MessageApp.debounce(() => {
            this.searchUsers(userSearchInput.value);
        }, 300));

        // Back button (mobile)
        const backBtn = document.getElementById('back-btn');
        backBtn.addEventListener('click', () => {
            MessageApp.toggleSidebar();
        });

        // Menu button
        const menuBtn = document.getElementById('menu-btn');
        menuBtn.addEventListener('click', () => {
            this.showMenu();
        });

        // Search input
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('input', MessageApp.debounce(() => {
            this.searchChats(searchInput.value);
        }, 300));
    }

    handleTyping() {
        if (!this.currentRoom || !this.socket) return;

        // Send typing status
        if (!this.isTyping) {
            this.isTyping = true;
            this.socket.send(JSON.stringify({
                type: 'typing',
                is_typing: true
            }));
        }

        // Clear previous timer
        clearTimeout(this.typingTimer);

        // Set timer to stop typing
        this.typingTimer = setTimeout(() => {
            this.isTyping = false;
            if (this.socket) {
                this.socket.send(JSON.stringify({
                    type: 'typing',
                    is_typing: false
                }));
            }
        }, 1000);
    }

    async sendMessage() {
        const messageInput = document.getElementById('message-input');
        const content = messageInput.value.trim();

        if (!content || !this.currentRoom) return;

        try {
            // Clear input
            messageInput.value = '';
            messageInput.style.height = 'auto';
            document.getElementById('send-btn').disabled = true;

            // Send via WebSocket for real-time delivery
            if (this.socket) {
                this.socket.send(JSON.stringify({
                    type: 'chat_message',
                    message: content,
                    message_type: 'text'
                }));
            }

        } catch (error) {
            console.error('Error sending message:', error);
            MessageApp.showToast('Failed to send message', 'error');
        }
    }

    async handleFileUpload(file) {
        if (!this.currentRoom) return;

        try {
            MessageApp.showToast('Uploading file...', 'info');

            // Upload file
            const uploadResult = await api.uploadFile(file, (progress) => {
                // Show upload progress
                console.log(`Upload progress: ${progress}%`);
            });

            // Send file message
            const messageData = {
                message_type: file.type.startsWith('image/') ? 'image' : 'file',
                content: '',
                file: uploadResult.file_url,
                file_name: file.name,
                file_size: file.size
            };

            if (this.socket) {
                this.socket.send(JSON.stringify({
                    type: 'chat_message',
                    ...messageData
                }));
            }

            MessageApp.showToast('File sent successfully', 'success');

        } catch (error) {
            console.error('Error uploading file:', error);
            MessageApp.showToast('Failed to upload file', 'error');
        }
    }

    async searchUsers(query) {
        if (query.length < 2) {
            document.getElementById('user-search-results').innerHTML = '';
            return;
        }

        try {
            const results = await api.searchUsers(query);
            this.renderUserSearchResults(results.users);
        } catch (error) {
            console.error('Error searching users:', error);
        }
    }

    renderUserSearchResults(users) {
        const container = document.getElementById('user-search-results');
        
        if (users.length === 0) {
            container.innerHTML = '<div class="loading-placeholder">No users found</div>';
            return;
        }

        container.innerHTML = users.map(user => {
            const avatar = user.profile_picture 
                ? `<img src="${user.profile_picture}" alt="Avatar">`
                : MessageApp.getUserInitials(user.full_name || user.username);

            return `
                <div class="user-item" data-user-id="${user.id}">
                    <div class="user-avatar">${avatar}</div>
                    <div class="user-info">
                        <div class="user-name">${MessageApp.escapeHtml(user.full_name || user.username)}</div>
                        <div class="user-email">${MessageApp.escapeHtml(user.email)}</div>
                    </div>
                </div>
            `;
        }).join('');

        // Add click listeners
        container.querySelectorAll('.user-item').forEach(item => {
            item.addEventListener('click', async () => {
                const userId = item.dataset.userId;
                await this.startPrivateChat(userId);
                document.getElementById('new-chat-modal').style.display = 'none';
            });
        });
    }

    async startPrivateChat(userId) {
        try {
            const room = await api.createPrivateChat(userId);
            this.chatRooms.set(room.id, room);
            this.renderChatList();
            this.selectChat(room.id);
        } catch (error) {
            console.error('Error starting private chat:', error);
            MessageApp.showToast('Failed to start chat', 'error');
        }
    }

    searchChats(query) {
        const chatItems = document.querySelectorAll('.chat-item');
        
        chatItems.forEach(item => {
            const name = item.querySelector('.chat-name').textContent.toLowerCase();
            const message = item.querySelector('.chat-last-message').textContent.toLowerCase();
            const searchQuery = query.toLowerCase();
            
            if (name.includes(searchQuery) || message.includes(searchQuery)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    }

    showMenu() {
        // Simple menu for now - in a real app you'd show a proper dropdown
        const options = [
            { text: 'Profile', action: () => this.showProfile() },
            { text: 'Settings', action: () => this.showSettings() },
            { text: 'Logout', action: () => this.logout() }
        ];

        // For now, just show logout option
        if (confirm('Do you want to logout?')) {
            this.logout();
        }
    }

    showProfile() {
        // Navigate to profile page
        window.location.href = '/api/auth/web/profile/';
    }

    showSettings() {
        MessageApp.showToast('Settings coming soon!', 'info');
    }

    async logout() {
        try {
            await api.logout();
        } catch (error) {
            console.error('Logout error:', error);
            // Force logout even if API call fails
            window.location.href = '/api/auth/web/login/';
        }
    }
}

// Initialize the chat app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.chatApp = new ChatApp();
});
