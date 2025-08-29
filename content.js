// Content script for image selection
let isSelectingImage = false;
let selectedImageElement = null;
let isProcessingImage = false; // Guard against multiple simultaneous image processing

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

// Log that content script is loaded
logger.info('Nano Banana Try-On content script loaded on:', window.location.href);

// Test message passing
chrome.runtime.sendMessage({ action: 'contentScriptLoaded', url: window.location.href }, (response) => {
  if (chrome.runtime.lastError) {
    logger.warning('Background script not responding:', chrome.runtime.lastError);
  } else {
    logger.success('Background script communication working');
  }
});

// Single consolidated message listener
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startImageSelection') {
    startImageSelection();
    sendResponse({ success: true });
  } else if (request.action === 'ping') {
    sendResponse({ success: true, message: 'pong' });
  } else if (request.action === 'replaceSelectedImage') {
    try {
      const result = replaceImageOnWebsite(request.newImageData, request.originalImageUrl);
      sendResponse({ success: true, result: result });
    } catch (error) {
      logger.error('Error in replaceSelectedImage:', error);
      sendResponse({ success: false, error: error.message });
    }
  }
  
  // Return true to indicate we will send a response asynchronously
  return true;
});

function startImageSelection() {
  if (isSelectingImage) return;
  
  isSelectingImage = true;
  
  // Add visual feedback
  document.body.style.cursor = 'crosshair';
  
  // Add overlay to show we're in selection mode
  const overlay = document.createElement('div');
  overlay.id = 'image-selection-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.1);
    z-index: 999999;
    pointer-events: none;
  `;
  document.body.appendChild(overlay);
  
  // Add instruction text with improved styling
  const instruction = document.createElement('div');
  instruction.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 24px 32px;
    border-radius: 12px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 18px;
    font-weight: 600;
    z-index: 1000000;
    pointer-events: none;
    text-align: center;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    border: 2px solid rgba(255, 255, 255, 0.2);
    max-width: 90vw;
    word-wrap: break-word;
  `;
  instruction.innerHTML = `
    <div style="margin-bottom: 16px;">🎯 Select an Image</div>
    <div style="font-size: 14px; font-weight: 400; opacity: 0.9; margin-bottom: 16px;">
      Click on any clothing image to try it on with AI
    </div>
    <div style="font-size: 12px; opacity: 0.7;">
      Press ESC to cancel • Works on any website
    </div>
  `;
  document.body.appendChild(instruction);
  
  // Add click event listener to all images
  const images = document.querySelectorAll('img');
  let selectableImages = 0;
  
  images.forEach((img) => {
    // Only add listeners to images that are likely clothing items
    if (isClothingImage(img)) {
      img.addEventListener('click', handleImageClick);
      img.style.cursor = 'pointer';
      selectableImages++;
      
      // Add hover effect to show it's selectable
      img.addEventListener('mouseenter', () => {
        if (isSelectingImage) {
          img.style.transform = 'scale(1.05)';
          img.style.transition = 'transform 0.2s ease';
          img.style.boxShadow = '0 8px 25px rgba(102, 126, 234, 0.4)';
          img.style.borderRadius = '8px';
        }
      });
      
      img.addEventListener('mouseleave', () => {
        if (isSelectingImage) {
          img.style.transform = 'scale(1)';
          img.style.boxShadow = '';
          img.style.borderRadius = '';
        }
      });
    }
  });
  
  logger.info(`Image selection mode activated with ${selectableImages} selectable images`);
  
  // Add ESC key listener
  document.addEventListener('keydown', handleKeyDown);
  
  // Add click listener to document to cancel selection
  document.addEventListener('click', handleDocumentClick);
  
  // Show helpful message if no selectable images found
  if (selectableImages === 0) {
    showNotification('No clothing images found on this page. Try refreshing or navigating to a different page.', 'warning');
  }
}

async function handleImageClick(event) {
  event.preventDefault();
  event.stopPropagation();
  
  // Prevent multiple simultaneous image processing
  if (isProcessingImage) {
    logger.warning('Image processing already in progress, ignoring click');
    showNotification('Please wait, processing another image...', 'info');
    return;
  }
  
  isProcessingImage = true;
  
  const img = event.target;
  
  logger.info('Image clicked:', {
    src: img.src,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    complete: img.complete
  });
  
  // Remove previous selection
  if (selectedImageElement) {
    selectedImageElement.style.outline = '';
  }
  
  // Highlight selected image
  selectedImageElement = img;
  img.style.outline = '3px solid #667eea';
  img.dataset.aiSelected = 'true';
  img.dataset.aiSelectedAt = Date.now();
  
  try {
    // Show processing feedback
    showNotification('Processing image...', 'info');
    
    // Get image data (now async)
    const imageData = await getImageData(img);
    
    if (imageData) {
      logger.success('Image data obtained successfully, sending to background script');
      
      // Send image data back to popup via background script
      chrome.runtime.sendMessage({
        action: 'imageSelected',
        imageData: imageData,
        imageUrl: img.src
      }, (response) => {
        if (chrome.runtime.lastError) {
          logger.error('Error sending message:', chrome.runtime.lastError);
          showNotification('Error communicating with extension', 'error');
        } else {
          logger.success('Image data sent successfully');
          showNotification('Image selected successfully!', 'success');
        }
      });
      
      // Clean up selection mode
      cleanupImageSelection();
    } else {
      throw new Error('No image data received');
    }
  } catch (error) {
    logger.error('Failed to get image data:', error);
    
    // Show user-friendly error
    let errorMessage = 'Failed to process image. ';
    if (error.message.includes('CORS')) {
      errorMessage += 'This image cannot be processed due to website restrictions. Try selecting an image from the same website.';
    } else if (error.message.includes('size')) {
      errorMessage += 'Image file is too large. Please try a smaller image.';
    } else {
      errorMessage += 'Please try a different image.';
    }
    
    showNotification(errorMessage, 'error');
    
    // Clean up selection mode
    cleanupImageSelection();
  } finally {
    // Always reset the processing flag
    isProcessingImage = false;
  }
}

function handleKeyDown(event) {
  if (event.key === 'Escape') {
    cleanupImageSelection();
    showNotification('Image selection cancelled', 'info');
  }
}

function handleDocumentClick(event) {
  // Don't cancel if clicking on an image
  if (event.target.tagName === 'IMG') return;
  
  cleanupImageSelection();
  showNotification('Image selection cancelled', 'info');
}

function cleanupImageSelection() {
  isSelectingImage = false;
  
  // Reset cursor
  document.body.style.cursor = '';
  
  // Remove overlay
  const overlay = document.getElementById('image-selection-overlay');
  if (overlay) overlay.remove();
  
  // Remove instruction
  const instruction = document.querySelector('div[style*="z-index: 1000000"]');
  if (instruction) instruction.remove();
  
  // Remove image click listeners
  const images = document.querySelectorAll('img');
  images.forEach(img => {
    img.removeEventListener('click', handleImageClick);
    img.style.cursor = '';
    img.style.outline = '';
    img.style.transform = '';
    img.style.boxShadow = '';
    img.style.borderRadius = '';
  });
  
  // Remove event listeners
  document.removeEventListener('keydown', handleKeyDown);
  document.removeEventListener('click', handleDocumentClick);
  
  // Reset selection
  selectedImageElement = null;
}

function getImageData(img) {
  return new Promise((resolve, reject) => {
    try {
      logger.info('Processing image:', {
        src: img.src,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        complete: img.complete,
        crossOrigin: img.crossOrigin
      });
      
      // Create a canvas to get image data
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      // Set canvas dimensions to match image
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      
      // Check if image is loaded and has dimensions
      if (canvas.width === 0 || canvas.height === 0) {
        logger.info('Image not fully loaded, waiting...');
        
        img.onload = () => {
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          processImage();
        };
        return;
      }
      
      processImage();
      
      function processImage() {
        try {
          logger.info('Attempting to draw image to canvas...');
          
          // Try to draw image to canvas first (this works for same-origin images)
          ctx.drawImage(img, 0, 0);
          
          // Get base64 data
          const imageData = canvas.toDataURL('image/png');
          logger.success('Successfully processed image with canvas method');
          resolve(imageData);
          
        } catch (drawError) {
          logger.warning('Canvas method failed, trying fallback methods...', drawError);
          
          // Method 1: Check if it's already a data URL
          if (img.src && img.src.startsWith('data:')) {
            logger.success('Image is already a data URL');
            resolve(img.src);
            return;
          }
          
          // Method 2: Try to fetch the image through the background script
          // This bypasses CORS restrictions
          logger.info('Attempting to fetch image through background script...');
          
          // Send the image URL to background script to fetch it
          chrome.runtime.sendMessage({
            action: 'fetchImageData',
            imageUrl: img.src
          }, (response) => {
            if (chrome.runtime.lastError) {
              logger.warning('Background script fetch failed, trying other methods...');
              tryOtherMethods();
            } else if (response && response.success) {
              logger.success('Image fetched successfully through background script');
              resolve(response.imageData);
            } else {
              logger.warning('Background script fetch returned error, trying other methods...');
              tryOtherMethods();
            }
          });
          
          // Method 3: Try to create a new image element with crossOrigin
          function tryOtherMethods() {
            logger.info('Trying crossOrigin method...');
            
            const newImg = new Image();
            newImg.crossOrigin = 'anonymous';
            
            newImg.onload = function() {
              try {
                logger.success('CrossOrigin image loaded, processing...');
                
                const newCanvas = document.createElement('canvas');
                const newCtx = newCanvas.getContext('2d');
                
                newCanvas.width = newImg.naturalWidth;
                newCanvas.height = newImg.naturalHeight;
                
                newCtx.drawImage(newImg, 0, 0);
                const newImageData = newCanvas.toDataURL('image/png');
                
                logger.success('CrossOrigin method successful');
                resolve(newImageData);
              } catch (newDrawError) {
                logger.warning('CrossOrigin method failed:', newDrawError);
                fallbackToOriginalImage();
              }
            };
            
            newImg.onerror = function() {
              logger.warning('CrossOrigin image failed to load');
              fallbackToOriginalImage();
            };
            
            // Try to load the image
            newImg.src = img.src;
          }
          
          // Method 4: Fallback - try to get whatever data we can
          function fallbackToOriginalImage() {
            logger.info('Trying fallback methods...');
            
            // If the image has a naturalWidth and naturalHeight, it might be loaded
            if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
              try {
                logger.info('Trying fallback canvas method...');
                
                // Try to create a canvas with the current image state
                const fallbackCanvas = document.createElement('canvas');
                const fallbackCtx = fallbackCanvas.getContext('2d');
                
                fallbackCanvas.width = img.naturalWidth;
                fallbackCanvas.height = img.naturalHeight;
                
                // This might still fail due to CORS, but worth trying
                fallbackCtx.drawImage(img, 0, 0);
                const fallbackData = fallbackCanvas.toDataURL('image/png');
                
                logger.success('Fallback canvas method successful');
                resolve(fallbackData);
                return;
              } catch (fallbackError) {
                logger.warning('Fallback canvas method failed:', fallbackError);
              }
            }
            
            // Last resort: try to get the image as a blob if it's a blob URL
            if (img.src && img.src.startsWith('blob:')) {
              logger.info('Trying blob method...');

              try {
                fetch(img.src)
                  .then(response => response.blob())
                  .then(blob => {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      logger.success('Blob method successful');
                      resolve(reader.result);
                    };
                    reader.readAsDataURL(blob);
                  })
                  .catch(blobError => {
                    logger.error('Blob processing failed:', blobError);
                    reject(new Error('Unable to process image due to CORS restrictions. Please try selecting an image from the same website.'));
                  });
              } catch (blobError) {
                logger.error('Blob processing failed:', blobError);
                reject(new Error('Unable to process image due to CORS restrictions. Please try selecting an image from the same website.'));
              }
            } else {
              // Final fallback - provide a helpful error message
              logger.error('All image processing methods failed');
              reject(new Error('Unable to process this image due to CORS restrictions. The extension will now try to fetch it through the background script. If that fails, please try selecting an image from the same website.'));
            }
          }
        }
      }
      
    } catch (error) {
      logger.error('Error in getImageData:', error);
      reject(new Error('Failed to process image: ' + error.message));
    }
  });
}

function replaceImageOnWebsite(newImageData, originalImageUrl) {
  try {
    // Find the target image more reliably
    let targetImage = findTargetImage(originalImageUrl);
    
    if (targetImage) {
      // Store original image data for restoration
      storeOriginalImageData(targetImage);
      
      // Add visual styling to indicate it's AI-generated
      styleAsAIGenerated(targetImage);
      
      // Create an overlay image instead of replacing the original
      createImageOverlay(targetImage, newImageData);
      
      // Add restore functionality
      addRestoreButton(targetImage);
      
      showNotification('AI image applied to website!', 'success');
      
      return { success: true, message: 'Image replaced successfully' };
      
    } else {
      showNotification('Could not find the selected image on the page', 'error');
      return { success: false, message: 'No target image found' };
    }
    
  } catch (error) {
    logger.error('Error replacing image on website:', error);
    showNotification('Error replacing image: ' + error.message, 'error');
    return { success: false, message: error.message };
  }
}

// Enhanced target image finding
function findTargetImage(originalImageUrl) {
  // Method 1: Look for images with our selection outline
  let targetImage = document.querySelector('img[style*="outline: 3px solid #667eea"]');
  if (targetImage) {
    return targetImage;
  }
  
  // Method 2: Look for images with our data attribute
  targetImage = document.querySelector('img[data-ai-selected="true"]');
  if (targetImage) {
    return targetImage;
  }
  
  // Method 3: Try to find by URL (for non-data URLs)
  if (originalImageUrl && !originalImageUrl.startsWith('data:')) {
    targetImage = document.querySelector(`img[src="${originalImageUrl}"]`);
    if (targetImage) {
      return targetImage;
    }
  }
  
  // Method 4: Find any large visible image as fallback
  const allImages = document.querySelectorAll('img');
  for (let img of allImages) {
    if (img.offsetWidth > 200 && img.offsetHeight > 200 && 
        img.style.display !== 'none' && img.style.visibility !== 'hidden') {
      return img;
    }
  }
  
  return null;
}

// Store original image data more comprehensively
function storeOriginalImageData(imageElement) {
  if (!imageElement.dataset.originalSrc) {
    imageElement.dataset.originalSrc = imageElement.src;
  }
  if (!imageElement.dataset.originalStyle) {
    imageElement.dataset.originalStyle = imageElement.getAttribute('style') || '';
  }
  if (!imageElement.dataset.originalClasses) {
    imageElement.dataset.originalClasses = imageElement.className || '';
  }
}

// Enhanced styling for AI-generated images
function styleAsAIGenerated(imageElement) {
  // Add AI indicator styling
  imageElement.style.border = '3px solid #28a745';
  imageElement.style.borderRadius = '8px';
  imageElement.style.boxShadow = '0 4px 12px rgba(40, 167, 69, 0.3)';
  
  // Add a subtle glow effect
  imageElement.style.filter = 'drop-shadow(0 0 8px rgba(40, 167, 69, 0.4))';
  
  // Mark as AI-replaced
  imageElement.dataset.aiReplaced = 'true';
  imageElement.dataset.aiReplacedAt = Date.now();
}

function addRestoreButton(imageElement) {
  // Remove existing restore button if any
  const existingButton = document.querySelector('.ai-restore-button');
  if (existingButton) {
    existingButton.remove();
  }
  
  // Create restore button
  const restoreButton = document.createElement('button');
  restoreButton.className = 'ai-restore-button';
  restoreButton.textContent = '🤖 This site has been modified by AI. Restore to original';
  // Make it a sticky, full-width banner at the top of the tab
  restoreButton.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    width: 100%;
    height: 56px;
    background: #20bc47;
    color: white;
    border: none;
    border-radius: 0;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    z-index: 1000002;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    transition: background 0.2s ease, transform 0.1s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  `;
  
  // Add hover effects
  restoreButton.addEventListener('mouseenter', () => {
    restoreButton.style.background = '#c82333';
  });
  
  restoreButton.addEventListener('mouseleave', () => {
    restoreButton.style.background = '#20bc47';
  });
  
  // Add click handler to restore original image
  restoreButton.addEventListener('click', () => {
    logger.info('Restoring original image...');
    restoreOriginalImage(imageElement);
  });
  
  // Add to page
  document.body.appendChild(restoreButton);
}

// Create an overlay image that sits on top of the original
function createImageOverlay(originalImage, newImageData) {
  try {
    // Remove any existing overlay
    const existingOverlay = document.getElementById('ai-image-overlay');
    if (existingOverlay) {
      existingOverlay.remove();
    }
    
    // Create the overlay container
    const overlayContainer = document.createElement('div');
    overlayContainer.id = 'ai-image-overlay';
    overlayContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 1000000;
      pointer-events: none;
    `;
    
    // Create the new image element
    const overlayImage = document.createElement('img');
    overlayImage.src = newImageData.startsWith('data:') ? newImageData : `data:image/png;base64,${newImageData}`;
    overlayImage.style.cssText = `
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(40, 167, 69, 0.3);
    `;
    
    // Add the image to the overlay container
    overlayContainer.appendChild(overlayImage);
    
    // Position the overlay relative to the original image
    const parentElement = originalImage.parentElement;
    
    // Make sure the parent has relative positioning
    if (getComputedStyle(parentElement).position === 'static') {
      parentElement.style.position = 'relative';
    }
    
    // Position the overlay
    overlayContainer.style.position = 'absolute';
    overlayContainer.style.top = '0px';
    overlayContainer.style.left = '0px';
    overlayContainer.style.width = '100%';
    overlayContainer.style.height = '100%';
    
    // Add the overlay to the parent element
    parentElement.appendChild(overlayContainer);
    
    // Store reference to the overlay for restoration
    originalImage.dataset.aiOverlayId = 'ai-image-overlay';
    
    // Add click handler to the overlay for restore functionality
    overlayContainer.addEventListener('click', () => {
      restoreOriginalImage(originalImage);
    });
    
    // Make overlay clickable
    overlayContainer.style.pointerEvents = 'auto';
    overlayContainer.style.cursor = 'pointer';
    
    // Add hover effect
    overlayContainer.addEventListener('mouseenter', () => {
      overlayContainer.style.opacity = '0.9';
    });
    
    overlayContainer.addEventListener('mouseleave', () => {
      overlayContainer.style.opacity = '1';
    });
    
  } catch (error) {
    logger.error('Error creating image overlay:', error);
  }
}

// Restore the original image by removing the overlay
function restoreOriginalImage(originalImage) {
  try {
    // Remove the overlay
    const overlay = document.getElementById('ai-image-overlay');
    if (overlay) {
      overlay.remove();
    }
    
    // Remove AI styling
    originalImage.style.border = '';
    originalImage.style.borderRadius = '';
    originalImage.style.boxShadow = '';
    originalImage.style.filter = '';
    
    // Remove restore button
    const restoreButton = document.querySelector('.ai-restore-button');
    if (restoreButton) {
      restoreButton.remove();
    }
    
    // Clear overlay reference
    delete originalImage.dataset.aiOverlayId;
    
    showNotification('Original image restored!', 'success');
    
  } catch (error) {
    logger.error('Error restoring original image:', error);
  }
}

function showNotification(message, type = 'info') {
  // Remove existing notifications
  const existingNotifications = document.querySelectorAll('.ai-notification');
  existingNotifications.forEach(notification => notification.remove());
  
  // Create notification
  const notification = document.createElement('div');
  notification.className = `ai-notification ai-notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    border-radius: 8px;
    color: white;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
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
      notification.style.background = '#28a745';
      break;
    case 'error':
      notification.style.background = '#dc3545';
      break;
    case 'warning':
      notification.style.background = '#ffc107';
      notification.style.color = '#212529';
      break;
    default:
      notification.style.background = '#17a2b8';
  }
  
  // Add animation CSS
  if (!document.querySelector('#ai-notification-styles')) {
    const style = document.createElement('style');
    style.id = 'ai-notification-styles';
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
    `;
    document.head.appendChild(style);
  }
  
  // Add to page
  document.body.appendChild(notification);
  
  // Remove after 5 seconds
  setTimeout(() => {
    if (notification.parentNode) {
      notification.remove();
    }
  }, 5000);
}

// Helper function to identify clothing images
function isClothingImage(img) {
  // Skip very small images (likely icons)
  if (img.naturalWidth < 100 || img.naturalHeight < 100) {
    return false;
  }
  
  // Skip images that are likely not clothing (based on common patterns)
  const src = img.src.toLowerCase();
  const alt = (img.alt || '').toLowerCase();
  
  // Skip common non-clothing image types
  const skipPatterns = [
    'logo', 'icon', 'avatar', 'profile', 'banner', 'advertisement',
    'button', 'arrow', 'close', 'menu', 'hamburger', 'search',
    'cart', 'heart', 'star', 'share', 'download', 'upload'
  ];
  
  for (const pattern of skipPatterns) {
    if (src.includes(pattern) || alt.includes(pattern)) {
      return false;
    }
  }
  
  // Skip images with very small display size
  if (img.offsetWidth < 80 || img.offsetHeight < 80) {
    return false;
  }
  
  return true;
}
