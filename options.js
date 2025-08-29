// Options page JavaScript
document.addEventListener('DOMContentLoaded', function() {
  const form = document.getElementById('optionsForm');
  const apiKeyInput = document.getElementById('apiKey');
  const statusDiv = document.getElementById('status');
  const toggleKeyBtn = document.getElementById('toggleKeyVisibility');
  
  // Photo upload elements
  const userPhotoInput = document.getElementById('userPhoto');
  const photoUploadArea = document.getElementById('photoUploadArea');
  const photoPreview = document.getElementById('photoPreview');
  const previewImage = document.getElementById('previewImage');
  const removePhotoBtn = document.getElementById('removePhotoBtn');

  // Enhanced logging with consistent formatting
  const logger = {
    info: (message, data = null) => {
      console.log(`ℹ️ ${message}`, data || '');
    },
    success: (message, data = null) => {
      console.log(`✅ ${message}`, data || '');
    },
    warning: (message, data = null) => {
      console.warn(`⚠️ ${message}`, data || '');
    },
    error: (message, data = null) => {
      console.error(`❌ ${message}`, data || '');
    }
  };

  logger.info('Options page initialized');

  // Load saved API key and user photo
  chrome.storage.local.get(['geminiApiKey', 'userPhoto'], function(result) {
    if (result.geminiApiKey) {
      apiKeyInput.value = result.geminiApiKey;
      logger.info('API key loaded from storage');
    }
    if (result.userPhoto) {
      showPhotoPreview(result.userPhoto);
      logger.info('User photo loaded from storage');
    }
  });

  // Photo upload functionality
  photoUploadArea.addEventListener('click', () => {
    userPhotoInput.click();
  });

  // Keyboard accessibility for upload area
  photoUploadArea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      userPhotoInput.click();
    }
  });

  userPhotoInput.addEventListener('change', handlePhotoUpload);
  removePhotoBtn.addEventListener('click', removePhoto);

  // Toggle API key visibility
  toggleKeyBtn.addEventListener('click', toggleKeyVisibility);

  function handlePhotoUpload(event) {
    const file = event.target.files[0];
    if (file) {
      logger.info('Photo upload started:', {
        name: file.name,
        size: file.size,
        type: file.type
      });

      // Validate file type
      if (!file.type.startsWith('image/')) {
        showStatus('Please select an image file', 'error');
        return;
      }

      // Validate file size (5MB limit)
      if (file.size > 5 * 1024 * 1024) {
        showStatus('Photo size must be less than 5MB', 'error');
        return;
      }

      // Show loading state
      showStatus('Processing photo...', 'info');

      const reader = new FileReader();
      reader.onload = function(e) {
        const imageData = e.target.result;
        logger.success('Photo processed successfully');
        showPhotoPreview(imageData);
        saveUserPhoto(imageData);
      };
      
      reader.onerror = function() {
        logger.error('Error reading photo file');
        showStatus('Error reading photo file', 'error');
      };
      
      reader.readAsDataURL(file);
    }
  }

  function showPhotoPreview(imageData) {
    previewImage.src = imageData;
    photoPreview.classList.remove('hidden');
    photoUploadArea.style.display = 'none';
    logger.info('Photo preview displayed');
  }

  function removePhoto() {
    photoPreview.classList.add('hidden');
    photoUploadArea.style.display = 'block';
    userPhotoInput.value = '';
    
    chrome.storage.local.remove(['userPhoto'], () => {
      if (chrome.runtime.lastError) {
        logger.error('Error removing photo:', chrome.runtime.lastError);
        showStatus('Error removing photo: ' + chrome.runtime.lastError.message, 'error');
      } else {
        logger.success('Photo removed successfully');
        showStatus('Photo removed successfully', 'success');
      }
    });
  }

  function saveUserPhoto(imageData) {
    chrome.storage.local.set({ userPhoto: imageData }, () => {
      if (chrome.runtime.lastError) {
        logger.error('Error saving photo:', chrome.runtime.lastError);
        showStatus('Error saving photo: ' + chrome.runtime.lastError.message, 'error');
      } else {
        logger.success('Photo saved successfully');
        showStatus('Photo saved successfully!', 'success');
      }
    });
  }

  // Handle form submission
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    
    const apiKey = apiKeyInput.value.trim();
    
    if (!apiKey) {
      showStatus('Please enter an API key', 'error');
      return;
    }

    // Basic validation of API key format
    if (!apiKey.startsWith('AI')) {
      showStatus('Please enter a valid Gemini API key (should start with "AI")', 'error');
      return;
    }

    logger.info('Saving API key...');
    showStatus('Saving API key...', 'info');

    // Save API key to storage
    chrome.storage.local.set({ geminiApiKey: apiKey }, () => {
      if (chrome.runtime.lastError) {
        logger.error('Error saving API key:', chrome.runtime.lastError);
        showStatus('Error saving API key: ' + chrome.runtime.lastError.message, 'error');
      } else {
        logger.success('API key saved successfully');
        showStatus('Settings saved successfully!', 'success');
        
        // Clear input after successful save for security
        setTimeout(() => {
          apiKeyInput.value = '';
          showStatus('API key cleared from input for security', 'info');
        }, 2000);
      }
    });
  });

  function showStatus(message, type) {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
    statusDiv.style.display = 'block';
    
    // Log the status
    switch (type) {
      case 'success':
        logger.success('Status:', message);
        break;
      case 'error':
        logger.error('Status:', message);
        break;
      case 'warning':
        logger.warning('Status:', message);
        break;
      default:
        logger.info('Status:', message);
    }
    
    // Hide status after 5 seconds
    setTimeout(() => {
      statusDiv.style.display = 'none';
    }, 5000);
  }

  function toggleKeyVisibility() {
    if (apiKeyInput.type === 'password') {
      apiKeyInput.type = 'text';
      toggleKeyBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
          <line x1="1" y1="1" x2="23" y2="23"/>
        </svg>
      `;
      toggleKeyBtn.title = 'Hide key';
      logger.info('API key visibility toggled to visible');
    } else {
      apiKeyInput.type = 'password';
      toggleKeyBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
      `;
      toggleKeyBtn.title = 'Show key';
      logger.info('API key visibility toggled to hidden');
    }
  }

  // Add input validation and real-time feedback
  apiKeyInput.addEventListener('input', function() {
    const value = this.value.trim();
    
    // Remove any existing validation styling
    this.style.borderColor = '';
    this.style.boxShadow = '';
    
    if (value && !value.startsWith('AI')) {
      // Show warning styling
      this.style.borderColor = '#ffc107';
      this.style.boxShadow = '0 0 0 3px rgba(255, 193, 7, 0.1)';
    } else if (value && value.startsWith('AI')) {
      // Show success styling
      this.style.borderColor = '#28a745';
      this.style.boxShadow = '0 0 0 3px rgba(40, 167, 69, 0.1)';
    }
  });

  // Add focus and blur effects
  apiKeyInput.addEventListener('focus', function() {
    this.style.borderColor = '#6366f1';
    this.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.15)';
  });

  apiKeyInput.addEventListener('blur', function() {
    const value = this.value.trim();
    if (value && !value.startsWith('AI')) {
      this.style.borderColor = '#ffc107';
      this.style.boxShadow = '0 0 0 3px rgba(255, 193, 7, 0.1)';
    } else if (value && value.startsWith('AI')) {
      this.style.borderColor = '#28a745';
      this.style.boxShadow = '0 0 0 3px rgba(40, 167, 69, 0.1)';
    } else {
      this.style.borderColor = '';
      this.style.boxShadow = '';
    }
  });

  logger.success('Options page setup completed');
});
