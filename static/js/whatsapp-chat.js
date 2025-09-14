// Enhanced WhatsApp-like Chat Application

class WhatsAppChat {
    constructor() {
        this.currentRoom = null;
        this.currentUser = null;
        this.socket = null;
        this.typingTimer = null;
        this.isTyping = false;
        this.messages = new Map();
        this.chatRooms = new Map();
        this.emojiPickerVisible = false;
        this.replyToMessage = null;
        
        this.init();
    }

    async init() {
        try {
            // Get current user info from the page
            const userDataElement = document.getElementById('user-data');
            if (userDataElement) {
                this.currentUser = JSON.parse(userDataElement.textContent);
                this.userInfo = this.currentUser; // Set userInfo for compatibility
                console.log('User data loaded:', this.currentUser);
                this.updateUserInfo();
            } else {
                console.error('User data element not found');
                this.showToast('User data not found', 'error');
                return;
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
            console.log('Updating UI for user:', this.currentUser.email);
            
            if (this.currentUser.profile_picture) {
                userAvatar.innerHTML = `<img src="${this.currentUser.profile_picture}" alt="Profile">`;
            } else {
                const initials = this.getInitials(this.currentUser.first_name, this.currentUser.last_name);
                userAvatar.innerHTML = initials || '<i class="fas fa-user"></i>';
            }
            
            const fullName = `${this.currentUser.first_name} ${this.currentUser.last_name}`.trim();
            userName.textContent = fullName || this.currentUser.username;
            
            // Update page title to show current user
            document.title = `WhatsApp Clone - ${fullName || this.currentUser.username}`;
        }
    }

    getInitials(firstName, lastName) {
        const first = firstName ? firstName.charAt(0).toUpperCase() : '';
        const last = lastName ? lastName.charAt(0).toUpperCase() : '';
        return first + last;
    }

    async loadChatRooms() {
        try {
            const response = await fetch('/chat/rooms/');
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            const rooms = data.rooms || [];
            
            this.chatRooms.clear();
            rooms.forEach(room => {
                this.chatRooms.set(room.id, room);
            });
            
            this.renderChatList(rooms);
        } catch (error) {
            console.error('Error loading chat rooms:', error);
            this.showToast('Failed to load chat rooms', 'error');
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

        const avatar = this.getInitials(room.name.split(' ')[0], room.name.split(' ')[1] || '') || '<i class="fas fa-user"></i>';

        return `
            <div class="chat-item" data-room-id="${room.id}" onclick="chatApp.selectRoom('${room.id}')">
                <div class="chat-avatar">${avatar}</div>
                <div class="chat-content">
                    <div class="chat-header-info">
                        <span class="chat-name">${this.escapeHtml(room.name)}</span>
                        <span class="chat-time">${lastMessageTime}</span>
                    </div>
                    <div class="chat-meta">
                        <span class="chat-preview">${this.escapeHtml(room.last_message || 'No messages yet')}</span>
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
            const response = await fetch(`/chat/room/${roomId}/`);
            const room = await response.json();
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
        chatAvatar.innerHTML = this.getInitials(room.name.split(' ')[0], room.name.split(' ')[1] || '') || '<i class="fas fa-user"></i>';
    }

    async loadMessages(roomId) {
        try {
            const response = await fetch(`/chat/room/${roomId}/messages/`);
            const data = await response.json();
            const messages = data.messages || [];
            
            // Sort messages by created_at timestamp to ensure chronological order
            const sortedMessages = messages.sort((a, b) => {
                return new Date(a.created_at) - new Date(b.created_at);
            });
            
            this.messages.set(roomId, sortedMessages);
            this.renderMessages(sortedMessages);

        } catch (error) {
            console.error('Error loading messages:', error);
        }
    }

    renderMessages(messages) {
        const container = document.getElementById('messages-container');
        
        if (messages.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; color: var(--text-secondary); padding: 40px;">
                    <i class="fas fa-comments" style="font-size: 48px; margin-bottom: 16px; opacity: 0.5;"></i>
                    <p>No messages yet. Start the conversation!</p>
                </div>
            `;
            return;
        }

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

        let content = this.escapeHtml(message.content);
        content = this.linkify(content);

        return `
            <div class="message ${isSent ? 'sent' : 'received'}" data-message-id="${message.id}" data-timestamp="${message.created_at}" oncontextmenu="event.preventDefault(); chatApp.showContextMenu(event, '${message.id}')">
                <div class="message-bubble">
                    <div class="message-content">${content}</div>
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

        // Menu button - show profile modal
        document.getElementById('menu-btn')?.addEventListener('click', () => {
            this.showProfileModal();
        });

        // Status button
        document.getElementById('status-btn')?.addEventListener('click', () => {
            this.showStatusModal();
        });

        // Settings button
        document.getElementById('settings-btn')?.addEventListener('click', () => {
            this.showSettingsModal();
        });

        // Close modals
        document.getElementById('close-modal-btn')?.addEventListener('click', () => {
            this.hideNewChatModal();
        });

        document.getElementById('close-profile-modal')?.addEventListener('click', () => {
            this.hideProfileModal();
        });

        document.getElementById('close-settings-modal')?.addEventListener('click', () => {
            this.hideSettingsModal();
        });

        document.getElementById('close-status-modal')?.addEventListener('click', () => {
            this.hideStatusModal();
        });

        // Profile functionality
        document.getElementById('save-profile-btn')?.addEventListener('click', () => {
            this.saveProfile();
        });

        document.getElementById('logout-btn')?.addEventListener('click', () => {
            this.logout();
        });

        document.getElementById('avatar-edit-btn')?.addEventListener('click', () => {
            document.getElementById('avatar-upload').click();
        });

        document.getElementById('avatar-upload')?.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleAvatarUpload(e.target.files[0]);
            }
        });

        // Status functionality
        document.getElementById('save-status-btn')?.addEventListener('click', () => {
            this.saveStatus();
        });

        // Settings functionality
        document.getElementById('dark-mode-toggle')?.addEventListener('change', (e) => {
            this.toggleDarkMode(e.target.checked);
        });

        document.getElementById('message-sound-toggle')?.addEventListener('change', (e) => {
            this.toggleMessageSound(e.target.checked);
        });

        document.getElementById('desktop-notifications-toggle')?.addEventListener('change', (e) => {
            this.toggleDesktopNotifications(e.target.checked);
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

        // Context menu
        document.addEventListener('click', () => {
            this.hideContextMenu();
        });

        // Reply functionality
        document.getElementById('cancel-reply')?.addEventListener('click', () => {
            this.cancelReply();
        });

        // Click outside modals to close
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-overlay')) {
                this.hideAllModals();
            }
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.hideAllModals();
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
            const formData = new FormData();
            formData.append('content', content);
            formData.append('message_type', 'text');
            
            if (this.replyToMessage) {
                formData.append('reply_to', this.replyToMessage);
            }
            
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await fetch(`/chat/rooms/${this.currentRoom.id}/send/`, {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // Clear input
                messageInput.value = '';
                messageInput.style.height = 'auto';
                document.getElementById('send-btn').disabled = true;
                
                // Clear reply
                this.cancelReply();
                
                // Add message to UI
                this.addMessageToUI(data);
                
                // Update chat list
                await this.loadChatRooms();
            } else {
                this.showToast(data.errors || 'Failed to send message', 'error');
            }
            
        } catch (error) {
            console.error('Error sending message:', error);
            this.showToast('Failed to send message', 'error');
        }
    }

    toggleEmojiPicker() {
        const emojiPicker = document.getElementById('emoji-picker');
        if (emojiPicker) {
            this.emojiPickerVisible = !this.emojiPickerVisible;
            emojiPicker.style.display = this.emojiPickerVisible ? 'block' : 'none';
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
        this.emojiPickerVisible = false;
        document.getElementById('emoji-picker').style.display = 'none';
    }

    addMessageToUI(message) {
        const container = document.getElementById('messages-container');
        const messageHtml = this.renderMessage(message);
        
        // Find the correct position to insert the message chronologically
        const messageTime = new Date(message.created_at);
        const existingMessages = container.querySelectorAll('.message');
        
        let insertPosition = existingMessages.length; // Default to end
        
        // Find where to insert the message based on timestamp
        for (let i = 0; i < existingMessages.length; i++) {
            const existingMessage = existingMessages[i];
            const existingTime = new Date(existingMessage.dataset.timestamp || 0);
            
            if (messageTime < existingTime) {
                insertPosition = i;
                break;
            }
        }
        
        // Debug logging
        console.log('Adding message:', {
            content: message.content,
            timestamp: message.created_at,
            messageTime: messageTime,
            insertPosition: insertPosition,
            totalMessages: existingMessages.length
        });
        
        // Insert the message at the correct position
        if (insertPosition === existingMessages.length) {
            // Insert at the end
            container.insertAdjacentHTML('beforeend', messageHtml);
        } else {
            // Insert before the message at insertPosition
            const targetMessage = existingMessages[insertPosition];
            targetMessage.insertAdjacentHTML('beforebegin', messageHtml);
        }
        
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
            const response = await fetch(`/accounts/search-users/?q=${encodeURIComponent(query)}`);
            const data = await response.json();
            const users = data.users || [];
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
                    <h4>${this.escapeHtml(user.first_name)} ${this.escapeHtml(user.last_name)}</h4>
                    <p>${this.escapeHtml(user.email)}</p>
                </div>
            </div>
        `).join('');
    }

    async startChat(userId) {
        try {
            const formData = new FormData();
            formData.append('user_id', userId);
            
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await fetch('/chat/create-private-chat/', {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.hideNewChatModal();
                await this.loadChatRooms();
                this.selectRoom(data.id);
            } else {
                this.showToast(data.error || 'Failed to start chat', 'error');
            }
            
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
                // Only add message if it's for the current room
                if (data.message.room_id === this.currentRoom?.id) {
                    this.addMessageToUI(data.message);
                }
                // Update chat list to show new message
                this.loadChatRooms();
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
            this.sendTypingStatus(true);
        }

        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => {
            this.isTyping = false;
            this.sendTypingStatus(false);
        }, 1000);
    }

    sendTypingStatus(isTyping) {
        if (this.socket) {
            this.socket.send(JSON.stringify({
                type: 'typing',
                is_typing: isTyping
            }));
        }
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
            const chatPreview = item.querySelector('.chat-preview').textContent.toLowerCase();
            const searchQuery = query.toLowerCase();
            
            if (chatName.includes(searchQuery) || chatPreview.includes(searchQuery)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    }

    showContextMenu(event, messageId) {
        event.preventDefault();
        
        const contextMenu = document.getElementById('context-menu');
        contextMenu.style.display = 'block';
        contextMenu.style.left = event.pageX + 'px';
        contextMenu.style.top = event.pageY + 'px';
        
        // Store message ID for context actions
        contextMenu.dataset.messageId = messageId;
    }

    hideContextMenu() {
        const contextMenu = document.getElementById('context-menu');
        contextMenu.style.display = 'none';
    }

    // Context menu actions
    replyToMessage(messageId) {
        // Implementation for reply functionality
        this.replyToMessage = messageId;
        // Show reply preview
        this.showReplyPreview();
    }

    showReplyPreview() {
        const replyPreview = document.getElementById('reply-preview');
        replyPreview.style.display = 'block';
    }

    cancelReply() {
        this.replyToMessage = null;
        const replyPreview = document.getElementById('reply-preview');
        replyPreview.style.display = 'none';
    }

    async handleFileUpload(file) {
        try {
            if (!this.currentRoom) return;

            const formData = new FormData();
            formData.append('file', file);
            formData.append('message_type', file.type.startsWith('image/') ? 'image' : 'file');
            
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await fetch(`/chat/rooms/${this.currentRoom.id}/send/`, {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            
            const data = await response.json();
            
            if (response.ok) {
                this.addMessageToUI(data);
                await this.loadChatRooms();
            } else {
                this.showToast(data.errors || 'Failed to upload file', 'error');
            }
            
        } catch (error) {
            console.error('Error uploading file:', error);
            this.showToast('Failed to upload file', 'error');
        }
    }

    // Utility methods
    formatTime(date) {
        const now = new Date();
        const diff = now - date;
        
        if (diff < 60000) {
            return 'now';
        } else if (diff < 3600000) {
            return Math.floor(diff / 60000) + 'm';
        } else if (diff < 86400000) {
            return Math.floor(diff / 3600000) + 'h';
        } else if (diff < 604800000) {
            return Math.floor(diff / 86400000) + 'd';
        } else {
            return date.toLocaleDateString();
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    linkify(text) {
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        return text.replace(urlRegex, '<a href="$1" target="_blank" style="color: #25D366; text-decoration: underline;">$1</a>');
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
            font-weight: 500;
        `;
        
        if (type === 'error') {
            toast.style.background = '#dc3545';
        } else if (type === 'success') {
            toast.style.background = '#28a745';
        }
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }

    // Profile Modal Functions
    showProfileModal() {
        document.getElementById('profile-modal').style.display = 'flex';
        this.loadProfileData();
    }

    hideProfileModal() {
        document.getElementById('profile-modal').style.display = 'none';
    }

    loadProfileData() {
        // Load user profile data
        const firstName = document.getElementById('profile-first-name');
        const lastName = document.getElementById('profile-last-name');
        const username = document.getElementById('profile-username');
        const email = document.getElementById('profile-email');
        const bio = document.getElementById('profile-bio');

        if (this.userInfo) {
            firstName.value = this.userInfo.first_name || '';
            lastName.value = this.userInfo.last_name || '';
            username.value = this.userInfo.username || '';
            email.value = this.userInfo.email || '';
            bio.value = this.userInfo.bio || '';
        }
    }

    async saveProfile() {
        const formData = new FormData();
        formData.append('first_name', document.getElementById('profile-first-name').value);
        formData.append('last_name', document.getElementById('profile-last-name').value);
        formData.append('email', document.getElementById('profile-email').value);
        formData.append('bio', document.getElementById('profile-bio').value);

        try {
            const response = await fetch('/accounts/update-profile/', {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': this.getCSRFToken()
                }
            });

            if (response.ok) {
                this.showToast('Profile updated successfully!', 'success');
                this.hideProfileModal();
                this.updateUserInfo();
            } else {
                this.showToast('Failed to update profile', 'error');
            }
        } catch (error) {
            console.error('Error updating profile:', error);
            this.showToast('Error updating profile', 'error');
        }
    }

    async handleAvatarUpload(file) {
        const formData = new FormData();
        formData.append('avatar', file);

        try {
            const response = await fetch('/accounts/upload-avatar/', {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': this.getCSRFToken()
                }
            });

            if (response.ok) {
                const data = await response.json();
                this.updateAvatar(data.avatar_url);
                this.showToast('Avatar updated successfully!', 'success');
            } else {
                this.showToast('Failed to update avatar', 'error');
            }
        } catch (error) {
            console.error('Error uploading avatar:', error);
            this.showToast('Error uploading avatar', 'error');
        }
    }

    updateAvatar(avatarUrl) {
        const avatarElements = document.querySelectorAll('.user-avatar, .profile-avatar-large');
        avatarElements.forEach(avatar => {
            if (avatarUrl) {
                avatar.innerHTML = `<img src="${avatarUrl}" alt="Avatar">`;
            } else {
                avatar.innerHTML = '<i class="fas fa-user"></i>';
            }
        });
    }

    logout() {
        if (confirm('Are you sure you want to logout?')) {
            window.location.href = '/accounts/logout/';
        }
    }

    // Settings Functions
    showSettingsModal() {
        document.getElementById('settings-modal').style.display = 'flex';
        this.loadSettings();
    }

    hideSettingsModal() {
        document.getElementById('settings-modal').style.display = 'none';
    }

    loadSettings() {
        // Load settings from localStorage
        const darkMode = localStorage.getItem('darkMode') === 'true';
        const messageSound = localStorage.getItem('messageSound') !== 'false';
        const desktopNotifications = localStorage.getItem('desktopNotifications') === 'true';

        document.getElementById('dark-mode-toggle').checked = darkMode;
        document.getElementById('message-sound-toggle').checked = messageSound;
        document.getElementById('desktop-notifications-toggle').checked = desktopNotifications;

        // Apply dark mode if enabled
        if (darkMode) {
            document.body.classList.add('dark-mode');
        }
    }

    toggleDarkMode(enabled) {
        localStorage.setItem('darkMode', enabled);
        if (enabled) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    }

    toggleMessageSound(enabled) {
        localStorage.setItem('messageSound', enabled);
        this.messageSoundEnabled = enabled;
    }

    toggleDesktopNotifications(enabled) {
        localStorage.setItem('desktopNotifications', enabled);
        if (enabled) {
            this.requestNotificationPermission();
        }
    }

    async requestNotificationPermission() {
        if ('Notification' in window) {
            const permission = await Notification.requestPermission();
            if (permission === 'granted') {
                this.showToast('Desktop notifications enabled!', 'success');
            } else {
                this.showToast('Desktop notifications blocked', 'error');
            }
        }
    }

    // Status Functions
    showStatusModal() {
        document.getElementById('status-modal').style.display = 'flex';
        this.loadStatus();
    }

    hideStatusModal() {
        document.getElementById('status-modal').style.display = 'none';
    }

    loadStatus() {
        const statusText = localStorage.getItem('userStatus') || '';
        document.getElementById('status-text').value = statusText;
    }

    async saveStatus() {
        const statusText = document.getElementById('status-text').value;
        localStorage.setItem('userStatus', statusText);
        
        try {
            const response = await fetch('/accounts/update-status/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCSRFToken()
                },
                body: JSON.stringify({ status: statusText })
            });

            if (response.ok) {
                this.showToast('Status updated successfully!', 'success');
                this.hideStatusModal();
            } else {
                this.showToast('Failed to update status', 'error');
            }
        } catch (error) {
            console.error('Error updating status:', error);
            this.showToast('Error updating status', 'error');
        }
    }

    // Utility Functions
    hideAllModals() {
        const modals = ['profile-modal', 'settings-modal', 'status-modal', 'new-chat-modal'];
        modals.forEach(modalId => {
            const modal = document.getElementById(modalId);
            if (modal) {
                modal.style.display = 'none';
            }
        });
    }

    getCSRFToken() {
        return document.querySelector('[name=csrfmiddlewaretoken]')?.value || '';
    }

    // Play notification sound
    playNotificationSound() {
        if (this.messageSoundEnabled) {
            const audio = new Audio('/static/sounds/notification.mp3');
            audio.play().catch(() => {
                // Fallback to system beep
                console.log('\a');
            });
        }
    }

    // Show desktop notification
    showDesktopNotification(title, body) {
        if (Notification.permission === 'granted' && localStorage.getItem('desktopNotifications') === 'true') {
            new Notification(title, {
                body: body,
                icon: '/static/images/logo.png'
            });
        }
    }

    // Debug method to check current user
    debugUserInfo() {
        console.log('=== USER DEBUG INFO ===');
        console.log('Current User:', this.currentUser);
        console.log('User Info:', this.userInfo);
        console.log('Page User Data:', document.getElementById('user-data')?.textContent);
        console.log('========================');
    }

    // Method to refresh user data from server
    async refreshUserData() {
        try {
            const response = await fetch('/chat/current-user/', {
                method: 'GET',
                headers: {
                    'X-CSRFToken': this.getCSRFToken()
                }
            });
            
            if (response.ok) {
                const userData = await response.json();
                this.currentUser = userData;
                this.userInfo = userData;
                this.updateUserInfo();
                console.log('User data refreshed:', userData);
            }
        } catch (error) {
            console.error('Error refreshing user data:', error);
        }
    }
}

// Initialize the chat application
let chatApp;

// Function to reinitialize chat app (useful for debugging)
function reinitializeChat() {
    if (chatApp) {
        chatApp = null;
    }
    chatApp = new WhatsAppChat();
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM loaded, initializing chat app...');
    chatApp = new WhatsAppChat();
});

// Handle page visibility change (when switching tabs)
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && chatApp) {
        console.log('Page became visible, refreshing user data...');
        // Re-read user data from the page
        const userDataElement = document.getElementById('user-data');
        if (userDataElement) {
            const newUserData = JSON.parse(userDataElement.textContent);
            if (chatApp.currentUser && newUserData.id !== chatApp.currentUser.id) {
                console.log('User changed, reinitializing...');
                reinitializeChat();
            }
        }
    }
});