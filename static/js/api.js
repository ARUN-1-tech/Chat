// API client for the messaging app

class MessageAPI {
    constructor() {
        this.baseURL = '/chat';
        this.setupDefaults();
    }

    setupDefaults() {
        // Set default headers for CSRF protection
        if (typeof axios !== 'undefined') {
            axios.defaults.headers.common['X-CSRFToken'] = MessageApp.getCSRFToken();
            
            // Request interceptor
            axios.interceptors.request.use(
                config => {
                    MessageApp.showLoading();
                    return config;
                },
                error => {
                    MessageApp.hideLoading();
                    return Promise.reject(error);
                }
            );

            // Response interceptor
            axios.interceptors.response.use(
                response => {
                    MessageApp.hideLoading();
                    return response;
                },
                error => {
                    MessageApp.hideLoading();
                    if (error.response?.status === 401) {
                        this.handleUnauthorized();
                    }
                    return Promise.reject(error);
                }
            );
        }
    }

    handleUnauthorized() {
        window.location.href = '/accounts/login/';
    }

    // Remove token-based authentication since using Django sessions

    // User search (no authentication methods needed since using traditional Django auth)
    async searchUsers(query) {
        try {
            const response = await axios.get(`/accounts/search/?q=${encodeURIComponent(query)}`);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    // Chat rooms
    async getChatRooms() {
        try {
            const response = await axios.get(`${this.baseURL}/rooms/`);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async getChatRoom(roomId) {
        try {
            const response = await axios.get(`${this.baseURL}/rooms/${roomId}/`);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async createPrivateChat(userId) {
        try {
            const formData = new FormData();
            formData.append('user_id', userId);
            
            // Add CSRF token
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await axios.post(`${this.baseURL}/create-private-chat/`, formData, {
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async createGroupChat(groupData) {
        try {
            const formData = new FormData();
            formData.append('name', groupData.name);
            formData.append('description', groupData.description || '');
            formData.append('room_type', 'group');
            if (groupData.participants) {
                groupData.participants.forEach(id => {
                    formData.append('participants', id);
                });
            }
            const response = await axios.post(`${this.baseURL}/create-group/`, formData);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    // Messages
    async getMessages(roomId, page = 1) {
        try {
            const response = await axios.get(`${this.baseURL}/rooms/${roomId}/messages/`, {
                params: { page }
            });
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async sendMessage(roomId, messageData) {
        try {
            const formData = new FormData();
            if (messageData.content) {
                formData.append('content', messageData.content);
            }
            if (messageData.file) {
                formData.append('file', messageData.file);
            }
            if (messageData.reply_to) {
                formData.append('reply_to', messageData.reply_to);
            }
            
            // Add CSRF token
            const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]').value;
            formData.append('csrfmiddlewaretoken', csrfToken);
            
            const response = await axios.post(`${this.baseURL}/rooms/${roomId}/send/`, formData, {
                headers: {
                    'X-CSRFToken': csrfToken
                }
            });
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async editMessage(messageId, content) {
        try {
            const formData = new FormData();
            formData.append('content', content);
            const response = await axios.post(`${this.baseURL}/messages/${messageId}/edit/`, formData);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async deleteMessage(messageId) {
        try {
            const response = await axios.post(`${this.baseURL}/messages/${messageId}/delete/`);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async addReaction(messageId, reaction) {
        try {
            const formData = new FormData();
            formData.append('reaction', reaction);
            const response = await axios.post(`${this.baseURL}/messages/${messageId}/react/`, formData);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async removeReaction(messageId) {
        try {
            const response = await axios.post(`${this.baseURL}/messages/${messageId}/unreact/`);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    async searchMessages(roomId, query) {
        try {
            const response = await axios.get(`${this.baseURL}/rooms/${roomId}/search/`, {
                params: { q: query }
            });
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    // Typing status
    async updateTypingStatus(roomId, isTyping) {
        try {
            const formData = new FormData();
            formData.append('is_typing', isTyping);
            await axios.post(`${this.baseURL}/rooms/${roomId}/typing/`, formData);
        } catch (error) {
            console.error('Typing status error:', error);
        }
    }

    // File upload
    async uploadFile(file) {
        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await axios.post(`${this.baseURL}/upload/`, formData);
            return response.data;
        } catch (error) {
            throw this.handleError(error);
        }
    }

    // Error handling
    handleError(error) {
        let message = 'An error occurred';
        
        if (error.response) {
            // Server responded with error status
            const { status, data } = error.response;
            
            if (data.detail) {
                message = data.detail;
            } else if (data.error) {
                message = data.error;
            } else if (data.message) {
                message = data.message;
            } else if (typeof data === 'string') {
                message = data;
            } else if (status === 400) {
                message = 'Invalid request';
            } else if (status === 401) {
                message = 'Authentication required';
            } else if (status === 403) {
                message = 'Permission denied';
            } else if (status === 404) {
                message = 'Not found';
            } else if (status === 500) {
                message = 'Server error';
            }
        } else if (error.request) {
            // Network error
            message = 'Network error. Please check your connection.';
        } else {
            // Other error
            message = error.message || 'Unknown error';
        }

        MessageApp.showToast(message, 'error');
        return new Error(message);
    }
}

// Create global API instance
window.api = new MessageAPI();
