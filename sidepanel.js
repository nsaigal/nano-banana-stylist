// Side Panel JavaScript - Handles the Chrome Side Panel interface
let selectedImageData = null;
let currentPrompt = '';
let includeProfileImage = false;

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

// DOM elements
const selectImageBtn = document.getElementById('selectImageBtn');
const changeImageBtn = document.getElementById('changeImageBtn');
const loadImageBtn = document.getElementById('loadImageBtn');
const analyzeBtn = document.getElementById('analyzeBtn');
const promptInput = document.getElementById('promptInput');
const includeProfileImageCheckbox = document.getElementById('includeProfileImage');
const imageUrlInput = document.getElementById('imageUrlInput');
const imagePreview = document.getElementById('imagePreview');
const selectedImage = document.getElementById('selectedImage');
const loadingSpinner = document.getElementById('loadingSpinner');
const results = document.getElementById('results');
const textResult = document.getElementById('textResult');
const imageResult = document.getElementById('imageResult');
const promptMeta = document.getElementById('promptMeta');

// Initialize the side panel
document.addEventListener('DOMContentLoaded', () => {
  logger.info('Side panel initialized');
  setupEventListeners();
  loadSavedState();
  updateAnalyzeButton(); // Ensure button state is correct on load
});

function setupEventListeners() {
  // Step 1: Select image
  selectImageBtn.addEventListener('click', async () => {
    try {
      logger.info('Starting image selection process...');
      
      // Get the active tab to send the message
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        throw new Error('No active tab found');
      }
      
      // Send message to content script to start image selection
      await chrome.tabs.sendMessage(tab.id, { action: 'startImageSelection' });
      logger.success('Image selection message sent to content script');
      
      // Show user feedback
      showStatus('Image selection mode activated. Click on any clothing image on the page.', 'info');
      
    } catch (error) {
      logger.error('Error starting image selection:', error);
      showStatus('Error starting image selection: ' + error.message, 'error');
    }
  });

  // Change image button
  changeImageBtn.addEventListener('click', () => {
    selectedImageData = null;
    imagePreview.classList.add('hidden');
    selectImageBtn.style.display = 'inline-block';
    imageUrlInput.value = '';
    updateAnalyzeButton();
    saveState();
    showStatus('Image cleared. Select a new image to continue.', 'info');
  });

  // Load image from URL button
  loadImageBtn.addEventListener('click', async () => {
    const imageUrl = imageUrlInput.value.trim();
    if (!imageUrl) {
      showStatus('Please enter an image URL', 'error');
      return;
    }

    try {
      logger.info('Loading image from URL:', imageUrl);
      
      // Validate URL format
      try {
        new URL(imageUrl);
      } catch (urlError) {
        throw new Error('Please enter a valid URL (e.g., https://example.com/image.jpg)');
      }
      
      // Show loading state
      loadImageBtn.disabled = true;
      loadImageBtn.textContent = 'Loading...';
      showStatus('Loading image...', 'info');
      
      // Fetch the image and convert to data URL
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`Failed to load image: ${response.status} ${response.statusText}`);
      }
      
      // Check content type
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error('URL does not point to an image file');
      }
      
      const blob = await response.blob();
      
      // Check file size (limit to 10MB for demo purposes)
      if (blob.size > 10 * 1024 * 1024) {
        throw new Error('Image file too large (max 10MB)');
      }
      
      const reader = new FileReader();
      
      reader.onloadend = () => {
        const imageData = reader.result;
        logger.success('Image loaded from URL successfully');
        
        // Set the image data
        selectedImageData = imageData;
        selectedImage.src = imageData;
        imagePreview.classList.remove('hidden');
        selectImageBtn.style.display = 'none';
        
        updateAnalyzeButton();
        saveState();
        showStatus('Image loaded successfully!', 'success');
        
        // Reset button state
        loadImageBtn.disabled = false;
        loadImageBtn.textContent = 'Load Image';
      };
      
      reader.readAsDataURL(blob);
      
    } catch (error) {
      logger.error('Error loading image from URL:', error);
      showStatus('Failed to load image: ' + error.message, 'error');
      
      // Reset button state
      loadImageBtn.disabled = false;
      loadImageBtn.textContent = 'Load Image';
    }
  });

  // Step 2: Prompt input
  promptInput.addEventListener('input', () => {
    logger.info('Prompt input changed:', promptInput.value);
    currentPrompt = promptInput.value;
    
    // Update character counter
    try {
      const max = promptInput.getAttribute('maxlength') ? parseInt(promptInput.getAttribute('maxlength'), 10) : 0;
      if (max > 0 && promptMeta) {
        const length = promptInput.value.length;
        promptMeta.textContent = `${length}/${max}`;
        
        // Color coding for character count
        if (length > max * 0.9) {
          promptMeta.style.color = '#dc2626'; // Red when approaching limit
        } else if (length > max * 0.7) {
          promptMeta.style.color = '#f59e0b'; // Orange when getting close
        } else {
          promptMeta.style.color = '#6c757d'; // Default gray
        }
      }
    } catch (e) {
      // no-op for safety
    }
    
    updateAnalyzeButton();
    saveState();
  });

  // Step 2: Include profile image
  includeProfileImageCheckbox.addEventListener('change', () => {
    logger.info('Profile image checkbox changed:', includeProfileImageCheckbox.checked);
    includeProfileImage = includeProfileImageCheckbox.checked;
    saveState();
    
    if (includeProfileImage) {
      showStatus('Profile image will be included for personalized results', 'info');
    } else {
      showStatus('Profile image disabled', 'info');
    }
  });

  // Step 3: Analyze with Gemini AI
  analyzeBtn.addEventListener('click', async () => {
    if (!selectedImageData || !promptInput.value.trim()) {
      return;
    }

    try {
      logger.info('Starting Gemini AI analysis...');
      logger.info('Analysis request details:', {
        hasImageData: !!selectedImageData,
        imageDataLength: selectedImageData ? selectedImageData.length : 0,
        hasPrompt: !!promptInput.value.trim(),
        promptLength: promptInput.value.trim().length,
        includeUserImage: includeProfileImage
      });
      
      // Show loading state
      loadingSpinner.classList.remove('hidden');
      analyzeBtn.disabled = true;
      results.classList.add('hidden');
      showStatus('Generating AI image... This may take a few moments.', 'info');

      // Send to background script for Gemini API call
      const response = await chrome.runtime.sendMessage({
        action: 'analyzeImage',
        imageData: selectedImageData,
        prompt: promptInput.value.trim(),
        includeUserImage: includeProfileImage
      });

      logger.info('Analysis response received:', response);

      if (response && response.success) {
        logger.success('Analysis successful, displaying results...');
        displayResults(response);
        showStatus('AI image generated successfully!', 'success');
        
        // Replace the image on the website if we have a generated image
        if (response.image) {
          logger.info('Attempting to replace image on website...');
          try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab) {
              const replaceResponse = await chrome.runtime.sendMessage({
                action: 'replaceImageOnSite',
                newImageData: response.image,
                originalImageUrl: selectedImageData,
                tabId: tab.id
              });
              
              if (replaceResponse && replaceResponse.success) {
                logger.success('Image replacement initiated on website');
                showStatus('AI image applied to website! Check the page to see the result.', 'success');
              } else {
                logger.warning('Image replacement failed:', replaceResponse?.error);
                showStatus('Image generated but could not be applied to website.', 'warning');
              }
            }
          } catch (error) {
            logger.error('Error replacing image on website:', error);
            showStatus('Image generated but could not be applied to website.', 'warning');
          }
        }
      } else {
        const errorMessage = response?.error || 'Analysis failed with no specific error message';
        logger.error('Analysis failed:', errorMessage);
        throw new Error(errorMessage);
      }
    } catch (error) {
      logger.error('Error analyzing image:', error);
      
      // Show more specific error messages
      let userMessage = 'Error analyzing image: ';
      if (error.message.includes('API key not found')) {
        userMessage += 'Please set your Gemini API key in the extension options first.';
      } else if (error.message.includes('Invalid image data format')) {
        userMessage += 'The selected image could not be processed. Please try selecting a different image.';
      } else if (error.message.includes('Gemini API error')) {
        userMessage += 'The AI service encountered an error. Please try again later.';
      } else if (error.message.includes('Rate limit exceeded')) {
        userMessage += 'Too many requests. Please wait a moment and try again.';
      } else if (error.message.includes('temporarily unavailable')) {
        userMessage += 'The AI service is temporarily down. Please try again later.';
      } else {
        userMessage += error.message;
      }
      
      showStatus(userMessage, 'error');
    } finally {
      loadingSpinner.classList.add('hidden');
      analyzeBtn.disabled = false;
    }
  });
}

function updateAnalyzeButton() {
  const hasImage = selectedImageData !== null;
  const hasPrompt = promptInput.value.trim().length > 0;
  const shouldEnable = hasImage && hasPrompt;
  
  analyzeBtn.disabled = !shouldEnable;
  
  if (shouldEnable) {
    analyzeBtn.textContent = 'Generate Image';
    analyzeBtn.style.opacity = '1';
    analyzeBtn.title = 'Click to generate AI image';
  } else {
    if (!hasImage && !hasPrompt) {
      analyzeBtn.textContent = 'Select image and add prompt first';
      analyzeBtn.title = 'You need to select an image and add a prompt';
    } else if (!hasImage) {
      analyzeBtn.textContent = 'Select an image first';
      analyzeBtn.title = 'You need to select an image';
    } else {
      analyzeBtn.textContent = 'Add a prompt first';
      analyzeBtn.title = 'You need to add a prompt';
    }
    analyzeBtn.style.opacity = '0.5';
  }
}

function displayResults(response) {
  // Clear previous results
  textResult.innerHTML = '';
  imageResult.innerHTML = '';
  
  // Display text result
  if (response.text) {
    textResult.innerHTML = response.text.replace(/\n/g, '<br>');
  }

  // Display image result if available
  if (response.image) {
    imageResult.innerHTML = `
      <div class="ai-generated-image">
        <h4>AI Generated Image:</h4>
        <img src="data:image/png;base64,${response.image}" alt="AI Generated Image" style="max-width: 100%; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
        <div style="margin-top: 12px; text-align: center;">
          <button onclick="downloadImage('${response.image}', 'ai-generated-image.png')" class="btn btn-secondary" style="width: auto; padding: 8px 16px; font-size: 12px;">
            Download Image
          </button>
        </div>
      </div>
    `;
  }

  // Show results
  results.classList.remove('hidden');
}

// Download functionality for generated images
function downloadImage(base64Data, filename) {
  try {
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${base64Data}`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showStatus('Image download started!', 'success');
  } catch (error) {
    logger.error('Error downloading image:', error);
    showStatus('Failed to download image', 'error');
  }
}

// Status display function
function showStatus(message, type = 'info') {
  // Remove existing status messages
  const existingStatus = document.querySelector('.status-message');
  if (existingStatus) {
    existingStatus.remove();
  }
  
  // Create status message
  const statusDiv = document.createElement('div');
  statusDiv.className = `status-message status-${type}`;
  statusDiv.textContent = message;
  statusDiv.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    border-radius: 8px;
    color: white;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 13px;
    font-weight: 500;
    z-index: 1000001;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    animation: slideIn 0.3s ease;
    max-width: 300px;
    word-wrap: break-word;
  `;
  
  // Set background color based on type
  switch (type) {
    case 'success':
      statusDiv.style.background = '#28a745';
      break;
    case 'error':
      statusDiv.style.background = '#dc3545';
      break;
    case 'warning':
      statusDiv.style.background = '#ffc107';
      statusDiv.style.color = '#212529';
      break;
    default:
      statusDiv.style.background = '#17a2b8';
  }
  
  // Add animation CSS if not already present
  if (!document.querySelector('#status-animation-styles')) {
    const style = document.createElement('style');
    style.id = 'status-animation-styles';
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
    `;
    document.head.appendChild(style);
  }
  
  // Add to page
  document.body.appendChild(statusDiv);
  
  // Remove after 5 seconds
  setTimeout(() => {
    if (statusDiv.parentNode) {
      statusDiv.remove();
    }
  }, 5000);
}

// State persistence
function saveState() {
  chrome.storage.local.set({
    selectedImageData: selectedImageData,
    currentPrompt: currentPrompt,
    includeProfileImage: includeProfileImage
  });
}

function loadSavedState() {
  chrome.storage.local.get(['selectedImageData', 'currentPrompt', 'includeProfileImage'], (result) => {
    if (result.selectedImageData) {
      selectedImageData = result.selectedImageData;
      selectedImage.src = result.selectedImageData;
      imagePreview.classList.remove('hidden');
      selectImageBtn.style.display = 'none';
    }
    
    if (result.currentPrompt) {
      currentPrompt = result.currentPrompt;
      promptInput.value = result.currentPrompt;
      // Initialize character counter
      try {
        const max = promptInput.getAttribute('maxlength') ? parseInt(promptInput.getAttribute('maxlength'), 10) : 0;
        if (max > 0 && promptMeta) {
          const length = promptInput.value.length;
          promptMeta.textContent = `${length}/${max}`;
          // Set initial color
          if (length > max * 0.9) {
            promptMeta.style.color = '#dc2626';
          } else if (length > max * 0.7) {
            promptMeta.style.color = '#f59e0b';
          } else {
            promptMeta.style.color = '#6c757d';
          }
        }
      } catch (e) {}
    }

    if (result.includeProfileImage) {
      includeProfileImage = result.includeProfileImage;
      includeProfileImageCheckbox.checked = includeProfileImage;
    }
    
    updateAnalyzeButton();
  });
}

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'imageSelected') {
    logger.info('Image selected, updating side panel...');
    
    selectedImageData = request.imageData;
    selectedImage.src = request.imageData;
    imagePreview.classList.remove('hidden');
    selectImageBtn.style.display = 'none';
    
    updateAnalyzeButton();
    saveState();
    showStatus('Image selected successfully!', 'success');
    
    sendResponse({ success: true });
  }
});
