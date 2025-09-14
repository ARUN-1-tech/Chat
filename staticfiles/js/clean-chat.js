// Clean Modern Chat Application

class CleanChat {
    constructor() {
        this.currentRoom = null;
        this.currentUser = null;
        this.socket = null;
        this.messages = new Map();
        this.chatRooms = new Map();
        
        this.init();
    }

    async init() {
        try {
            // Get current user info
            const userDataElement = document.getElementById('user-data');
            if (userDataElement) {
                this.currentUser = JSON.parse(userDataElement.textContent);
                this.updateUserInfo();
            }

            // Setup event listeners first
            this.setupEventListeners();

            // Load chat rooms and ensure they appear in sidebar
            await this.loadChatRooms();
            
            // Force switch to chats tab to ensure visibility
            this.switchTab('chats');

            // Load initial data
            await this.loadFriends();
            await this.loadFriendRequests();

        } catch (error) {
            console.error('Initialization error:', error);
            this.showNotification('Failed to initialize chat', 'error');
        }
    }

    updateUserInfo() {
        const userAvatar = document.getElementById('user-avatar');
        const userName = document.getElementById('user-name');
        
        if (this.currentUser) {
            if (this.currentUser.profile_picture) {
                userAvatar.innerHTML = `<img src="${this.currentUser.profile_picture}" alt="Profile" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">`;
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
            const response = await fetch('/chat/rooms/');
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            
            if (data.error) {
                throw new Error(data.error);
            }
            
            const rooms = data.rooms || [];
            
            this.chatRooms.clear();
            rooms.forEach(room => {
                this.chatRooms.set(room.id, room);
            });
            
            this.renderChatList(rooms);
            
            // Auto-load first chat if available and no chat is currently selected
            if (rooms.length > 0 && !this.currentRoomId) {
                this.loadChatRoom(rooms[0].id);
            }
        } catch (error) {
            console.error('Error loading chat rooms:', error);
            this.showNotification('Failed to load chat rooms', 'error');
            
            // Show empty state with error message
            const chatList = document.getElementById('chat-list');
            if (chatList) {
                chatList.innerHTML = `
                    <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                        <i class="fas fa-exclamation-triangle" style="font-size: 32px; margin-bottom: 12px; opacity: 0.5; color: #e74c3c;"></i>
                        <p>Failed to load chats</p>
                        <p style="font-size: 12px; margin-top: 4px;">Please refresh the page or try again</p>
                        <button onclick="cleanChat.loadChatRooms()" style="margin-top: 12px; padding: 8px 16px; background: var(--primary-color); color: white; border: none; border-radius: 4px; cursor: pointer;">
                            Retry
                        </button>
                    </div>
                `;
            }
        }
    }

    renderChatList(rooms) {
        const chatList = document.getElementById('chat-list');
        
        if (!chatList) {
            console.error('Chat list element not found');
            return;
        }
        
        console.log('Rendering chat list with', rooms.length, 'rooms');
        
        if (rooms.length === 0) {
            chatList.innerHTML = `
                <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                    <i class="fas fa-comments" style="font-size: 32px; margin-bottom: 12px; opacity: 0.5;"></i>
                    <p>No conversations yet</p>
                    <p style="font-size: 12px; margin-top: 4px;">Start a new chat to begin messaging</p>
                </div>
            `;
            return;
        }

        chatList.innerHTML = rooms.map(room => this.renderChatItem(room)).join('');
        console.log('Chat list rendered successfully');
    }

    renderChatItem(room) {
        const lastMessageTime = room.last_message_time ? 
            this.formatTime(new Date(room.last_message_time)) : '';
        
        const unreadBadge = room.unread_count > 0 ? 
            `<span class="unread-badge">${room.unread_count}</span>` : '';

        const avatar = room.avatar ? 
            `<img src="${room.avatar}" alt="${room.name}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
            this.getInitials(room.name.split(' ')[0], room.name.split(' ')[1] || '');

        return `
            <div class="chat-item" data-room-id="${room.id}" onclick="cleanChat.selectRoom('${room.id}')">
                <div class="user-avatar">${avatar}</div>
                <div class="chat-info">
                    <div class="chat-name">${room.name}</div>
                    <div class="chat-preview">${room.last_message || 'No messages yet'}</div>
                </div>
                <div class="chat-meta">
                    <div class="chat-time">${lastMessageTime}</div>
                    ${unreadBadge}
                </div>
            </div>
        `;
    }

    async selectRoom(roomId) {
        try {
            // Remove active class from all chat items
            document.querySelectorAll('.chat-item').forEach(item => {
                item.classList.remove('active');
            });

            // Add active class to selected chat
            const selectedChat = document.querySelector(`[data-room-id="${roomId}"]`);
            if (selectedChat) {
                selectedChat.classList.add('active');
            }

            // Get room details
            const response = await fetch(`/chat/room/${roomId}/`);
            const roomData = await response.json();
            this.currentRoom = roomData;

            // Update chat header
            this.updateChatHeader(roomData);

            // Load messages
            await this.loadMessages(roomId);

            // Show chat interface
            document.getElementById('chat-header').style.display = 'flex';
            document.getElementById('message-input-container').style.display = 'block';
            document.querySelector('.welcome-screen').style.display = 'none';

        } catch (error) {
            console.error('Error selecting room:', error);
            this.showNotification('Failed to load chat', 'error');
        }
    }

    updateChatHeader(room) {
        const contactAvatar = document.getElementById('contact-avatar');
        const contactName = document.getElementById('contact-name');
        const contactStatus = document.getElementById('contact-status');

        if (room.avatar) {
            contactAvatar.innerHTML = `<img src="${room.avatar}" alt="${room.name}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">`;
        } else {
            const initials = this.getInitials(room.name.split(' ')[0], room.name.split(' ')[1] || '');
            contactAvatar.innerHTML = initials || '<i class="fas fa-user"></i>';
        }

        contactName.textContent = room.name;
        contactStatus.textContent = room.is_online ? 'Online' : 'Offline';
    }

    async loadMessages(roomId) {
        try {
            const response = await fetch(`/chat/room/${roomId}/messages/`);
            const data = await response.json();
            const messages = data.messages || [];
            
            this.renderMessages(messages);
        } catch (error) {
            console.error('Error loading messages:', error);
        }
    }

    renderMessages(messages) {
        const messagesArea = document.getElementById('messages-area');
        
        if (messages.length === 0) {
            messagesArea.innerHTML = `
                <div class="empty-state">
                    <p>No messages yet. Start the conversation!</p>
                </div>
            `;
            return;
        }

        const messagesHtml = messages.map(message => this.renderMessage(message)).join('');
        messagesArea.innerHTML = `<div class="messages-container">${messagesHtml}</div>`;
        
        // Auto-scroll to bottom for new messages (WhatsApp behavior)
        this.scrollToBottom();
    }

    renderMessage(message) {
        const isOwn = message.sender.id === this.currentUser.id;
        const messageClass = isOwn ? 'sent' : 'received';
        const time = this.formatTime(new Date(message.created_at));

        return `
            <div class="message ${messageClass}">
                <div class="message-bubble">
                    <div class="message-content">${message.content}</div>
                    <div class="message-meta">
                        <span class="message-time">${time}</span>
                        ${isOwn ? this.getMessageStatusIcon(message.status) : ''}
                    </div>
                </div>
            </div>
        `;
    }

    getMessageStatusIcon(status) {
        switch (status) {
            case 'sent':
                return '<span class="message-status status-sent"><i class="fas fa-check"></i></span>';
            case 'delivered':
                return '<span class="message-status status-delivered"><i class="fas fa-check-double"></i></span>';
            case 'read':
                return '<span class="message-status status-read"><i class="fas fa-check-double"></i></span>';
            default:
                return '<span class="message-status status-pending"><i class="fas fa-clock"></i></span>';
        }
    }

    scrollToBottom() {
        const messagesArea = document.getElementById('messages-area');
        if (messagesArea) {
            messagesArea.scrollTop = messagesArea.scrollHeight;
        }
    }

    setupEventListeners() {
        // Navigation tabs
        document.querySelectorAll('.nav-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                const tabElement = e.target.closest('.nav-tab');
                if (tabElement) {
                    this.switchTab(tabElement.dataset.tab);
                }
            });
        });

        // Typing indicator
        const messageInput = document.getElementById('message-input');
        if (messageInput) {
            let typingTimer;
            messageInput.addEventListener('input', () => {
                this.sendTypingStatus(true);
                clearTimeout(typingTimer);
                typingTimer = setTimeout(() => {
                    this.sendTypingStatus(false);
                }, 1000);
            });
        }

        // Profile button
        document.getElementById('profile-btn')?.addEventListener('click', () => {
            window.location.href = '/accounts/profile/';
        });

        // New chat button
        document.getElementById('new-chat-btn')?.addEventListener('click', () => {
            this.showNewChatModal();
        });
    }

    sendTypingStatus(isTyping) {
        if (!this.currentRoomId) return;
        
        fetch('/chat/typing-status/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': this.getCSRFToken()
            },
            body: JSON.stringify({
                room_id: this.currentRoomId,
                is_typing: isTyping
            })
        }).catch(error => {
            console.error('Error sending typing status:', error);
        });
    }

    formatTime(date) {
        const now = new Date();
        const messageDate = new Date(date);
        
        // If message is from today, show only time
        if (messageDate.toDateString() === now.toDateString()) {
            return messageDate.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
        }
        
        // If message is from yesterday
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        if (messageDate.toDateString() === yesterday.toDateString()) {
            return 'Yesterday';
        }
        
        // If message is from this week, show day name
        const weekAgo = new Date(now);
        weekAgo.setDate(weekAgo.getDate() - 7);
        if (messageDate > weekAgo) {
            return messageDate.toLocaleDateString('en-US', { weekday: 'long' });
        }
        
        // Otherwise show date
        return messageDate.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric'
        });
    }

    enhanceSearchFunctionality() {
        const searchInput = document.getElementById('chat-search');
        if (!searchInput) return;

        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            this.filterChats(query);
        });
    }

    filterChats(query) {
        const chatItems = document.querySelectorAll('.chat-item');
        
        chatItems.forEach(item => {
            const chatName = item.querySelector('.chat-name')?.textContent.toLowerCase() || '';
            const lastMessage = item.querySelector('.last-message')?.textContent.toLowerCase() || '';
            
            if (chatName.includes(query) || lastMessage.includes(query)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });

        // Close modals
        document.getElementById('close-modal-btn')?.addEventListener('click', () => {
            this.hideNewChatModal();
        });
        
        document.getElementById('close-friend-request-modal')?.addEventListener('click', () => {
            this.hideFriendRequestModal();
        });

        // Modal tabs
        document.querySelectorAll('.modal-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                this.switchModalTab(e.target.dataset.modalTab);
            });
        });

        // Friend request form
        document.getElementById('send-friend-request-btn')?.addEventListener('click', () => {
            this.sendFriendRequest();
        });
        
        document.getElementById('cancel-friend-request-btn')?.addEventListener('click', () => {
            this.hideFriendRequestModal();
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

        // Message input
        const messageInput = document.getElementById('message-input');
        const sendBtn = document.getElementById('send-btn');
        
        if (messageInput && sendBtn) {
            messageInput.addEventListener('input', () => {
                sendBtn.disabled = !messageInput.value.trim();
            });

            messageInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.sendMessage();
                }
            });
        }

        // Attach button
        document.getElementById('attach-btn')?.addEventListener('click', () => {
            document.getElementById('file-input').click();
        });

        // File input
        document.getElementById('file-input')?.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFileUpload(e.target.files[0]);
            }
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

        // Chat search
        document.getElementById('chat-search')?.addEventListener('input', (e) => {
            this.filterChats(e.target.value);
        });
    }

    switchTab(tabName) {
        try {
            // Remove active class from all tabs
            document.querySelectorAll('.nav-tab').forEach(tab => {
                tab.classList.remove('active');
            });
            
            // Add active class to clicked tab
            const activeTab = document.querySelector(`[data-tab="${tabName}"]`);
            if (activeTab) {
                activeTab.classList.add('active');
            }
            
            // Hide all content areas
            document.querySelectorAll('.content-area').forEach(area => {
                area.style.display = 'none';
            });
            
            // Show selected content area
            const contentArea = document.getElementById(`${tabName}-content`);
            if (contentArea) {
                contentArea.style.display = 'block';
            }
            
            // Update search placeholder
            const searchInput = document.getElementById('chat-search');
            if (searchInput) {
                const placeholders = {
                    'chats': 'Search conversations...',
                    'friends': 'Search friends...',
                    'groups': 'Search groups...',
                    'requests': 'Search requests...'
                };
                searchInput.placeholder = placeholders[tabName] || 'Search...';
            }
            
            // Load content for the tab
            this.loadTabContent(tabName);
            
            console.log(`Switched to ${tabName} tab`);
        } catch (error) {
            console.error('Error switching tab:', error);
        }
    }

    loadTabContent(tabName) {
        switch(tabName) {
            case 'chats':
                this.loadChatRooms();
                break;
            case 'friends':
                this.loadFriends();
                break;
            case 'requests':
                this.loadFriendRequests();
                break;
            case 'groups':
                this.loadGroups();
                break;
        }
    }

    loadGroups() {
        const groupsList = document.getElementById('groups-list');
        if (groupsList) {
            groupsList.innerHTML = `
                <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                    <i class="fas fa-users" style="font-size: 32px; margin-bottom: 12px; opacity: 0.5;"></i>
                    <p>Groups coming soon</p>
                    <p style="font-size: 12px; margin-top: 4px;">Group chat functionality will be available in the next update</p>
                </div>
            `;
        }
    }

    switchModalTab(tabName) {
        // Remove active class from all modal tabs
        document.querySelectorAll('.modal-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        
        // Add active class to clicked tab
        document.querySelector(`[data-modal-tab="${tabName}"]`).classList.add('active');
        
        // Hide all modal content areas
        document.querySelectorAll('.modal-content').forEach(content => {
            content.style.display = 'none';
        });
        
        // Show selected modal content
        document.getElementById(`${tabName}-modal-content`).style.display = 'block';
        
        if (tabName === 'friends') {
            this.loadFriendsForModal();
        }
    }

    async loadFriends() {
        try {
            const response = await fetch('/accounts/friends/');
            const data = await response.json();
            this.renderFriends(data.friends);
        } catch (error) {
            console.error('Error loading friends:', error);
        }
    }

    renderFriends(friends) {
        const friendsList = document.getElementById('friends-list');
        
        if (friends.length === 0) {
            friendsList.innerHTML = `
                <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                    <i class="fas fa-user-friends" style="font-size: 32px; margin-bottom: 12px; opacity: 0.5;"></i>
                    <p>No friends yet</p>
                    <p style="font-size: 12px; margin-top: 4px;">Send friend requests to connect with people</p>
                </div>
            `;
            return;
        }

        friendsList.innerHTML = friends.map(friend => {
            const avatar = friend.profile_picture ? 
                `<img src="${friend.profile_picture}" alt="${friend.username}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
                this.getInitials(friend.full_name.split(' ')[0], friend.full_name.split(' ')[1] || '');

            const statusClass = friend.is_online ? 'online' : 'offline';
            const statusText = friend.is_online ? 'Online' : `Last seen ${this.formatTime(new Date(friend.last_seen))}`;

            return `
                <div class="friend-item" data-user-id="${friend.id}" onclick="cleanChat.startChatWithFriend('${friend.id}')">
                    <div class="user-avatar">${avatar}</div>
                    <div class="friend-info">
                        <div class="friend-name">${friend.full_name}</div>
                        <div class="friend-status ${statusClass}">${statusText}</div>
                    </div>
                    <div class="friend-actions">
                        <button class="action-btn" onclick="event.stopPropagation(); cleanChat.startChatWithFriend('${friend.id}')" title="Start Chat">
                            <i class="fas fa-comment"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    async loadFriendRequests() {
        try {
            const response = await fetch('/accounts/friend-requests/');
            const data = await response.json();
            this.renderFriendRequests(data.received_requests, data.sent_requests);
            
            // Update notification badge
            const badge = document.getElementById('request-count');
            if (data.received_requests.length > 0) {
                badge.textContent = data.received_requests.length;
                badge.style.display = 'inline';
            } else {
                badge.style.display = 'none';
            }
        } catch (error) {
            console.error('Error loading friend requests:', error);
        }
    }

    renderFriendRequests(receivedRequests, sentRequests) {
        const receivedList = document.getElementById('received-requests-list');
        const sentList = document.getElementById('sent-requests-list');
        
        // Render received requests
        if (receivedRequests.length === 0) {
            receivedList.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 20px;">No pending requests</p>';
        } else {
            receivedList.innerHTML = receivedRequests.map(request => {
                const avatar = request.sender.profile_picture ? 
                    `<img src="${request.sender.profile_picture}" alt="${request.sender.username}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
                    this.getInitials(request.sender.full_name.split(' ')[0], request.sender.full_name.split(' ')[1] || '');

                return `
                    <div class="request-item">
                        <div class="user-avatar">${avatar}</div>
                        <div class="request-info">
                            <div class="request-name">${request.sender.full_name}</div>
                            <div class="request-message">${request.message || 'Wants to be your friend'}</div>
                            <div class="request-time">${this.formatTime(new Date(request.created_at))}</div>
                        </div>
                        <div class="request-actions">
                            <button class="btn-primary btn-sm" onclick="cleanChat.respondToFriendRequest(${request.id}, 'accept')">
                                <i class="fas fa-check"></i>
                            </button>
                            <button class="btn-secondary btn-sm" onclick="cleanChat.respondToFriendRequest(${request.id}, 'decline')">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }
        
        // Render sent requests
        if (sentRequests.length === 0) {
            sentList.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 20px;">No sent requests</p>';
        } else {
            sentList.innerHTML = sentRequests.map(request => {
                const avatar = request.receiver.profile_picture ? 
                    `<img src="${request.receiver.profile_picture}" alt="${request.receiver.username}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
                    this.getInitials(request.receiver.full_name.split(' ')[0], request.receiver.full_name.split(' ')[1] || '');

                return `
                    <div class="request-item">
                        <div class="user-avatar">${avatar}</div>
                        <div class="request-info">
                            <div class="request-name">${request.receiver.full_name}</div>
                            <div class="request-message">${request.message || 'Friend request sent'}</div>
                            <div class="request-time">${this.formatTime(new Date(request.created_at))}</div>
                        </div>
                        <div class="request-status">
                            <span class="status-pending">Pending</span>
                        </div>
                    </div>
                `;
            }).join('');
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
                document.getElementById('send-btn').disabled = true;
                
                // Add message to UI
                this.addMessageToUI(data);
            } else {
                this.showNotification(data.errors || 'Failed to send message', 'error');
            }
            
        } catch (error) {
            console.error('Error sending message:', error);
            this.showNotification('Failed to send message', 'error');
        }
    }

    async startChatWithFriend(friendId) {
        try {
            const formData = new FormData();
            formData.append('user_id', friendId);
            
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
                // Reload chat list
                await this.loadChatRooms();
                
                // Select the chat
                await this.selectRoom(data.id);
            } else {
                this.showNotification(data.error || 'Failed to start chat', 'error');
            }
            
        } catch (error) {
            console.error('Error starting chat with friend:', error);
            this.showNotification('Failed to start chat', 'error');
        }
    }

    async respondToFriendRequest(requestId, action) {
        try {
            const formData = new FormData();
            formData.append('action', action);
            
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await fetch(`/accounts/respond-friend-request/${requestId}/`, {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showNotification(data.message, 'success');
                await this.loadFriendRequests();
                await this.loadFriends();
                await this.loadChatRooms(); // Refresh chat rooms when friend is accepted
            } else {
                this.showNotification(data.error || 'Failed to respond to request', 'error');
            }
            
        } catch (error) {
            console.error('Error responding to friend request:', error);
            this.showNotification('Failed to respond to request', 'error');
        }
    }

    async loadFriendsForModal() {
        try {
            const response = await fetch('/accounts/friends/');
            const data = await response.json();
            this.renderFriendsForModal(data.friends);
        } catch (error) {
            console.error('Error loading friends for modal:', error);
        }
    }

    renderFriendsForModal(friends) {
        const friendsListModal = document.getElementById('friends-list-modal');
        
        if (friends.length === 0) {
            friendsListModal.innerHTML = `
                <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                    <i class="fas fa-user-friends" style="font-size: 32px; margin-bottom: 12px; opacity: 0.5;"></i>
                    <p>No friends to chat with</p>
                    <p style="font-size: 12px; margin-top: 4px;">Add friends to start conversations</p>
                </div>
            `;
            return;
        }

        friendsListModal.innerHTML = friends.map(friend => {
            const avatar = friend.profile_picture ? 
                `<img src="${friend.profile_picture}" alt="${friend.username}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
                this.getInitials(friend.full_name.split(' ')[0], friend.full_name.split(' ')[1] || '');

            return `
                <div class="user-item" onclick="cleanChat.startChatWithFriend('${friend.id}'); cleanChat.hideNewChatModal();">
                    <div class="user-avatar">${avatar}</div>
                    <div class="user-info">
                        <div class="chat-name">${friend.full_name}</div>
                        <div class="chat-preview">@${friend.username}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    showFriendRequestModal(user) {
        this.selectedUserForRequest = user;
        
        const userInfo = document.getElementById('friend-request-user-info');
        const avatar = user.profile_picture ? 
            `<img src="${user.profile_picture}" alt="${user.username}" style="width: 60px; height: 60px; border-radius: 50%; object-fit: cover;">` :
            `<div style="width: 60px; height: 60px; border-radius: 50%; background: var(--primary-color); display: flex; align-items: center; justify-content: center; color: white; font-size: 20px;">${this.getInitials(user.full_name.split(' ')[0], user.full_name.split(' ')[1] || '')}</div>`;

        userInfo.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px;">
                ${avatar}
                <div>
                    <div style="font-weight: 600; font-size: 16px;">${user.full_name}</div>
                    <div style="color: var(--text-secondary); font-size: 14px;">@${user.username}</div>
                </div>
            </div>
        `;
        
        document.getElementById('friend-request-modal').style.display = 'flex';
    }

    hideFriendRequestModal() {
        document.getElementById('friend-request-modal').style.display = 'none';
        document.getElementById('friend-request-message').value = "Hi! I'd like to add you as a friend.";
        this.selectedUserForRequest = null;
    }

    async sendFriendRequest() {
        if (!this.selectedUserForRequest) return;
        
        try {
            const formData = new FormData();
            formData.append('user_id', this.selectedUserForRequest.id);
            formData.append('message', document.getElementById('friend-request-message').value);
            
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await fetch('/accounts/send-friend-request/', {
                method: 'POST',
                body: formData,
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showNotification(data.message, 'success');
                this.hideFriendRequestModal();
                await this.loadFriendRequests();
            } else {
                this.showNotification(data.error || 'Failed to send friend request', 'error');
            }
            
        } catch (error) {
            console.error('Error sending friend request:', error);
            this.showNotification('Failed to send friend request', 'error');
        }
    }

    addMessageToUI(message) {
        const messagesArea = document.getElementById('messages-area');
        if (messagesArea) {
            let messagesContainer = messagesArea.querySelector('.messages-container');
            if (!messagesContainer) {
                messagesContainer = document.createElement('div');
                messagesContainer.className = 'messages-container';
                messagesArea.appendChild(messagesContainer);
            }
            
            const messageHtml = this.renderMessage(message);
            messagesContainer.insertAdjacentHTML('beforeend', messageHtml);
            
            // Scroll to bottom
            this.scrollToBottom();
        }
    }

    showNewChatModal() {
        document.getElementById('new-chat-modal').style.display = 'flex';
        document.getElementById('user-search-input').focus();
    }

    hideNewChatModal() {
        document.getElementById('new-chat-modal').style.display = 'none';
        document.getElementById('user-search-results').innerHTML = '';
        document.getElementById('user-search-input').value = '';
    }

    async searchUsers(query) {
        if (!query.trim()) {
            document.getElementById('user-search-results').innerHTML = '';
            return;
        }

        try {
            const response = await fetch(`/accounts/search-users/?q=${encodeURIComponent(query)}`);
            const data = await response.json();
            this.renderUserSearchResults(data.users || []);
        } catch (error) {
            console.error('Error searching users:', error);
        }
    }

    renderUserSearchResults(users) {
        const resultsContainer = document.getElementById('user-search-results');
        
        if (users.length === 0) {
            resultsContainer.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 20px;">No users found</p>';
            return;
        }

        resultsContainer.innerHTML = users.map(user => {
            const avatar = user.profile_picture ? 
                `<img src="${user.profile_picture}" alt="${user.username}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` :
                this.getInitials(user.full_name.split(' ')[0], user.full_name.split(' ')[1] || '');

            const actionButton = user.can_send_request ? 
                `<button class="btn-primary btn-sm" onclick="event.stopPropagation(); cleanChat.showFriendRequestModal(${JSON.stringify(user).replace(/"/g, '&quot;')})">
                    <i class="fas fa-user-plus"></i> Add Friend
                </button>` :
                `<span class="status-pending">Request Sent</span>`;

            return `
                <div class="user-item">
                    <div class="user-avatar">${avatar}</div>
                    <div class="user-info">
                        <div class="chat-name">${user.full_name}</div>
                        <div class="chat-preview">@${user.username}</div>
                    </div>
                    <div class="user-actions">
                        ${actionButton}
                    </div>
                </div>
            `;
        }).join('');
    }

    async createPrivateChat(userId) {
        try {
            const response = await api.createPrivateChat(userId);
            
            // Hide modal
            this.hideNewChatModal();
            
            // Reload chat list
            await this.loadChatRooms();
            
            // Select the new chat
            await this.selectRoom(response.id);
            
        } catch (error) {
            console.error('Error creating chat:', error);
            this.showNotification('Failed to create chat', 'error');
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

    async handleFileUpload(file) {
        try {
            if (!this.currentRoom) return;

            const messageData = { file };
            const response = await api.sendMessage(this.currentRoom.id, messageData);
            
            // Add message to UI
            this.addMessageToUI(response);
            
        } catch (error) {
            console.error('Error uploading file:', error);
            this.showNotification('Failed to upload file', 'error');
        }
    }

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

    showNotification(message, type = 'info') {
        // Prevent duplicate notifications
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(notif => {
            if (notif.textContent === message) {
                return; // Don't show duplicate
            }
        });

        // Simple notification implementation
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 20px;
            border-radius: 8px;
            color: white;
            font-weight: 500;
            z-index: 10000;
            max-width: 300px;
            word-wrap: break-word;
        `;
        
        if (type === 'success') {
            notification.style.background = 'var(--success-color)';
        } else if (type === 'error') {
            notification.style.background = 'var(--danger-color)';
        } else {
            notification.style.background = 'var(--primary-color)';
        }
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }

    async logout() {
        if (confirm('Are you sure you want to logout?')) {
            try {
                const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
                
                const response = await fetch('/accounts/logout/', {
                    method: 'POST',
                    headers: {
                        'X-CSRFToken': csrfToken,
                        'Content-Type': 'application/x-www-form-urlencoded',
                    },
                    body: `csrfmiddlewaretoken=${csrfToken}`
                });
                
                if (response.ok) {
                    window.location.href = '/accounts/login/';
                } else {
                    this.showNotification('Failed to logout', 'error');
                }
            } catch (error) {
                console.error('Error logging out:', error);
                this.showNotification('Failed to logout', 'error');
            }
        }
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
}

// Initialize the chat application
let cleanChat;
document.addEventListener('DOMContentLoaded', () => {
    cleanChat = new CleanChat();
});

// Add CSS animation
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
`;
document.head.appendChild(style);
