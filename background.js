// Background service worker for Gemini API integration
let geminiApiKey = null;
let lastSelectedImage = null; // Store last selected image data
let pendingImageFetches = new Map(); // Track pending image fetches to prevent duplicates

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

// Listen for messages from popup and content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  logger.info('Background script received message:', request);
  
  if (request.action === 'contentScriptLoaded') {
    logger.success('Content script loaded on:', request.url);
    sendResponse({ status: 'loaded' });
  } else if (request.action === 'analyzeImage') {
    logger.info('Starting image analysis...');
    
    (async () => {
      try {
        const result = await handleImageAnalysis(request);
        logger.success('Analysis completed, sending response:', result);
        sendResponse(result);
      } catch (error) {
        logger.error('Analysis failed:', error);
        sendResponse({ 
          success: false, 
          error: error.message || 'Analysis failed',
          errorCode: error.code || 'UNKNOWN_ERROR'
        });
      }
    })();
    
    return true; // Keep message channel open for async response
  } else if (request.action === 'imageSelected') {
    logger.info('Image selected, storing and forwarding to popup...');
    
    // Store the image data
    lastSelectedImage = {
      imageData: request.imageData,
      imageUrl: request.imageUrl,
      timestamp: Date.now()
    };
    
    // Try to forward to popup, but don't fail if popup is closed
    try {
      chrome.runtime.sendMessage(request);
      logger.success('Image data forwarded to popup');
    } catch (error) {
      logger.info('Popup not available, image stored for later use');
    }
    
    sendResponse({ status: 'stored_and_forwarded' });
  } else if (request.action === 'replaceImageOnSite') {
    logger.info('Replacing image on website...');
    
    // Forward the replace image request to the content script
    (async () => {
      try {
        let targetTabId = request.tabId;
        
        // If no tabId provided, get the active tab
        if (!targetTabId) {
          const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tabs.length > 0) {
            targetTabId = tabs[0].id;
            logger.info('Using active tab ID:', targetTabId);
          } else {
            throw new Error('No active tab found');
          }
        }
        
        // Verify the tab exists and check if content script is injected
        logger.info('Verifying tab exists...');
        try {
          const tab = await chrome.tabs.get(targetTabId);
          logger.success('Tab found:', {
            id: tab.id,
            url: tab.url,
            status: tab.status,
            active: tab.active
          });
          
          // Check if content script is injected by trying to send a test message
          logger.info('Testing content script communication...');
          chrome.tabs.sendMessage(targetTabId, { action: 'ping' }, (response) => {
            if (chrome.runtime.lastError) {
              logger.error('Content script not responding to ping:', chrome.runtime.lastError);
            } else {
              logger.success('Content script is responding to ping');
            }
          });
          
        } catch (error) {
          logger.error('Tab not found:', error);
          throw new Error(`Tab ${targetTabId} not found: ${error.message}`);
        }
        
        logger.info('Sending replace message to tab:', targetTabId);
        
        chrome.tabs.sendMessage(targetTabId, {
          action: 'replaceSelectedImage',
          newImageData: request.newImageData,
          originalImageUrl: request.originalImageUrl
        }, (response) => {
          if (chrome.runtime.lastError) {
            logger.error('Error sending replace message to content script:', chrome.runtime.lastError);
            sendResponse({ success: false, error: chrome.runtime.lastError.message });
          } else {
            logger.success('Replace image message sent to content script, response:', response);
            sendResponse({ success: true });
          }
        });
        
      } catch (error) {
        logger.error('Error sending replace message to content script:', error);
        sendResponse({ success: false, error: error.message });
      }
    })();
  } else if (request.action === 'getLastSelectedImage') {
    logger.info('Sending last selected image to popup...');
    
    if (lastSelectedImage && (Date.now() - lastSelectedImage.timestamp) < 30000) { // 30 seconds
      sendResponse({
        success: true,
        imageData: lastSelectedImage.imageData,
        imageUrl: lastSelectedImage.imageUrl
      });
    } else {
      sendResponse({
        success: false,
        message: 'No recent image selection'
      });
    }
  } else if (request.action === 'showSidebar') {
    logger.info('Showing sidebar...');
    // Send message to content script to show sidebar
    chrome.tabs.sendMessage(sender.tab.id, { action: 'showSidebar' }, (response) => {
      if (chrome.runtime.lastError) {
        logger.error('Error showing sidebar:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        logger.success('Sidebar show message sent');
        sendResponse({ success: true });
      }
    });
    return true; // Keep message channel open for async response
  } else if (request.action === 'fetchImageData') {
    logger.info('Fetching image data for:', request.imageUrl);
    
    // Check if we're already fetching this image
    if (pendingImageFetches.has(request.imageUrl)) {
      logger.warning('Image fetch already in progress for:', request.imageUrl);
      // Wait for the existing fetch to complete
      const existingPromise = pendingImageFetches.get(request.imageUrl);
      existingPromise.then(result => {
        sendResponse(result);
      }).catch(error => {
        sendResponse({ success: false, error: error.message });
      });
      return true;
    }
    
    // Create a new fetch promise
    const fetchPromise = (async () => {
      try {
        // Validate URL
        const url = new URL(request.imageUrl);
        if (!['http:', 'https:'].includes(url.protocol)) {
          throw new Error('Invalid URL protocol');
        }
        
        // Fetch the image from the background script (bypasses CORS)
        const response = await fetch(request.imageUrl);
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        // Check content type
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.startsWith('image/')) {
          throw new Error('URL does not point to an image');
        }
        
        // Convert to blob then to base64
        const blob = await response.blob();
        
        // Check file size (limit to 10MB for demo purposes)
        if (blob.size > 10 * 1024 * 1024) {
          throw new Error('Image file too large (max 10MB)');
        }
        
        const arrayBuffer = await blob.arrayBuffer();
        const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
        
        // Determine MIME type
        const mimeType = blob.type || 'image/png';
        const imageData = `data:${mimeType};base64,${base64}`;
        
        logger.success('Image fetched successfully, size:', base64.length);
        return {
          success: true,
          imageData: imageData
        };
        
      } catch (error) {
        logger.error('Error fetching image:', error);
        return {
          success: false,
          error: error.message
        };
      } finally {
        // Remove from pending fetches
        pendingImageFetches.delete(request.imageUrl);
      }
    })();
    
    // Store the promise
    pendingImageFetches.set(request.imageUrl, fetchPromise);
    
    // Wait for the result and send response
    fetchPromise.then(result => {
      sendResponse(result);
    }).catch(error => {
      logger.error('Unexpected error in fetchImageData:', error);
      sendResponse({ success: false, error: 'Unexpected error occurred' });
      pendingImageFetches.delete(request.imageUrl);
    });
    
    return true; // Keep message channel open for async response
  }
});

async function handleImageAnalysis(request) {
  try {
    logger.info('Starting image analysis with Gemini 2.5 Flash Image Preview...');
    
    // Validate request
    if (!request.imageData) {
      throw new Error('No image data provided');
    }
    
    if (!request.prompt) {
      throw new Error('No prompt provided');
    }
    
    // Validate prompt length
    if (request.prompt.length > 500) {
      throw new Error('Prompt too long (max 500 characters)');
    }
    
    // Get API key from storage
    if (!geminiApiKey) {
      logger.info('No API key in memory, checking storage...');
      const result = await chrome.storage.local.get(['geminiApiKey']);
      geminiApiKey = result.geminiApiKey;
      
      if (!geminiApiKey) {
        logger.error('No Gemini API key found in storage');
        throw new Error('Gemini API key not found. Please set it in the extension options.');
      }
      logger.success('API key loaded from storage');
    } else {
      logger.success('API key already in memory');
    }

    // Extract base64 data from data URL
    if (!request.imageData.startsWith('data:')) {
      throw new Error('Invalid image data format. Expected data URL.');
    }
    
    const base64Data = request.imageData.split(',')[1];
    if (!base64Data) {
      throw new Error('Could not extract base64 data from image data URL');
    }
    
    // Check if user has uploaded a photo for context
    const userPhotoResult = await chrome.storage.local.get(['userPhoto']);
    const userPhoto = userPhotoResult.userPhoto;
    
    if (userPhoto) {
      logger.info('User photo found, including in analysis for personalized recommendations');
    } else {
      logger.info('No user photo found, proceeding with clothing image only');
    }
    
    // Prepare the request to Gemini API with image-preview model
    const parts = [];
    
    // Add user photo first if available (for context)
    if (userPhoto && request.includeUserImage) {
      try {
        const [header, base64Data] = userPhoto.split(',');
        const mimeType = header.replace('data:', '').replace(';base64', '');
        
        if (!mimeType.startsWith('image/') || !base64Data) {
          throw new Error('Invalid user photo format. Only PNG and JPEG are supported.');
        }
        
        parts.push({
          inline_data: {
            mime_type: mimeType,
            data: base64Data
          }
        });
      } catch (error) {
        throw new Error('Invalid user photo format. Only PNG and JPEG are supported.');
      }
    }
    
    // Add the clothing image
    parts.push({
      inline_data: {
        mime_type: "image/png",
        data: base64Data
      }
    });

    const fullPrompt = `
    You are an expert AI fashion stylist and virtual try-on specialist. Your task is to create a realistic image showing how the clothing item(s) from the input image would look when worn.

    CRITICAL REQUIREMENTS:
    1. PERSON REPRESENTATION: ${userPhoto && request.includeUserImage ? 
       'Use the provided user photo as the primary reference for body type, facial features, skin tone, hair, and overall appearance. The person in the result should clearly resemble the user.' : 
       'If there is already a model or person wearing the clothing in the image, maintain their appearance and features. If no person is visible, create a diverse, realistic model that would naturally wear this type of clothing, similar to professional fashion retail photography (like Zara or other fashion brands).'}
    
    2. CLOTHING INTEGRATION:
       - Transfer the exact clothing items from the input image onto the person
       - Maintain the original colors, patterns, textures, and design details
       - Ensure proper fit and draping based on the person's body type
       - Adjust sizing naturally (sleeves, length, proportions)
    
    3. VISUAL CONSISTENCY:
       - Preserve the lighting style and direction from the original image
       - Keep similar background elements or create a complementary setting
       - Maintain the same photography style and quality
       - Use realistic shadows and highlights
    
    4. QUALITY STANDARDS:
       - Generate photorealistic results with high detail
       - Ensure natural fabric behavior and movement
       - Create believable interactions between clothing and body
       - Avoid any distortions, artifacts, or unnatural elements
    
    5. USER CUSTOMIZATION:
       ${request.prompt ? `Apply these specific modifications (note: the user may refer to the profile image as "me" or "I" or "my" or "myself"): "${request.prompt}"` : 'No additional modifications requested.'}
    
    OUTPUT: Generate a single, high-quality image that looks like a professional fashion photograph showing the person naturally wearing the clothing item(s).
    `;
    // Add the user's prompt
    parts.push({
      text: fullPrompt
    });
    
    const geminiRequest = {
      contents: [{
        role: "user",
        parts: parts
      }],
      generation_config: {
        response_modalities: ["IMAGE", "TEXT"],
        temperature: 1.0,
        top_p: 0.8,
        top_k: 40
      }
    };

    logger.info('Sending request to Gemini API...');
    logger.info('Model: gemini-2.5-flash-image-preview');

    // Make request to Gemini API with image-preview model
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image-preview:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(geminiRequest)
    });

    if (!response.ok) {
      const errorData = await response.json();
      logger.error('Gemini API error:', errorData);
      
      // Provide more specific error messages
      if (response.status === 400) {
        throw new Error('Invalid request to AI service. Please check your image and try again.');
      } else if (response.status === 401) {
        throw new Error('Invalid API key. Please check your Gemini API key in the extension options.');
      } else if (response.status === 429) {
        throw new Error('Rate limit exceeded. Please wait a moment and try again.');
      } else if (response.status >= 500) {
        throw new Error('AI service temporarily unavailable. Please try again later.');
      } else {
        throw new Error(`AI service error: ${errorData.error?.message || response.statusText}`);
      }
    }

    const data = await response.json();
    logger.info('Gemini API response received');
    
    // Extract both text and image responses
    let textResponse = '';
    let imageResponse = null;
    
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
      const parts = data.candidates[0].content.parts;
      logger.info(`Found ${parts.length} parts in response`);
      
      parts.forEach((part, index) => {
        if (part.text) {
          textResponse += part.text;
        } else if (part.inlineData && part.inlineData.data) {
          // Handle the correct structure: inlineData instead of inline_data
          imageResponse = part.inlineData.data;
          logger.success(`Image part ${index + 1} received, size:`, part.inlineData.data.length);
        } else if (part.inline_data && part.inline_data.data) {
          // Fallback for older API structure
          imageResponse = part.inline_data.data;
          logger.success(`Image part ${index + 1} received (fallback), size:`, part.inline_data.data.length);
        }
      });
    }
    
    logger.success('Analysis complete');
    
    const responseData = {
      success: true,
      text: textResponse,
      image: imageResponse
    };
    
    return responseData;

  } catch (error) {
    logger.error('Error in image analysis:', error);
    throw error; // Re-throw the error to be handled by the caller
  }
}

// Listen for installation to set up default settings
chrome.runtime.onInstalled.addListener(async () => {
  try {
    // Open options page to set API key
    chrome.runtime.openOptionsPage();
    
    // Set up side panel behavior - clicking extension icon opens the side panel
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    logger.success('Side panel behavior configured');
  } catch (error) {
    logger.error('Error setting side panel behavior:', error);
  }
});

// Listen for extension icon click - now opens the side panel automatically
chrome.action.onClicked.addListener(async (tab) => {
  logger.info('Extension icon clicked on tab:', tab.id);
  
  // Allow the extension to work on any website
  if (tab.url && tab.url.startsWith('http')) {
    logger.info('Valid website, opening side panel...');
    
    try {
      // Open the side panel for this tab
      await chrome.sidePanel.open({ tabId: tab.id });
      logger.success('Side panel opened successfully');
    } catch (error) {
      logger.error('Error opening side panel:', error);
    }
  } else {
    logger.warning('Invalid URL or chrome:// page:', tab.url);
  }
});

// Listen for storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.geminiApiKey) {
    geminiApiKey = changes.geminiApiKey.newValue;
    logger.info('API key updated from storage');
  }
});

// Create context menu for image analysis
chrome.runtime.onInstalled.addListener(async () => {
  try {
    // Remove any existing context menus first
    await chrome.contextMenus.removeAll();
    
    // Create the main context menu item
    chrome.contextMenus.create({
      id: 'aiStyleAssistant',
      title: 'AI Try-On Assistant',
      contexts: ['image']
    });
    
    // Create submenu items
    chrome.contextMenus.create({
      id: 'tryOnClothing',
      parentId: 'aiStyleAssistant',
      title: 'Try On This Clothing',
      contexts: ['image']
    });
    
    chrome.contextMenus.create({
      id: 'getStyleAdvice',
      parentId: 'aiStyleAssistant',
      title: 'Get Style Advice',
      contexts: ['image']
    });
    
    chrome.contextMenus.create({
      id: 'openSidePanel',
      parentId: 'aiStyleAssistant',
      title: 'Open Style Panel',
      contexts: ['image']
    });
    
    logger.success('Context menus created successfully');
  } catch (error) {
    logger.error('Error creating context menus:', error);
  }
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  logger.info('Context menu clicked:', info.menuItemId);
  
  if (info.menuItemId === 'tryOnClothing') {
    // Store the selected image and open side panel for try-on
    if (info.srcUrl) {
      lastSelectedImage = {
        imageData: info.srcUrl,
        imageUrl: info.srcUrl,
        timestamp: Date.now()
      };
      
      // Open the side panel
      try {
        await chrome.sidePanel.open({ tabId: tab.id });
        logger.success('Side panel opened for clothing try-on');
      } catch (error) {
        logger.error('Error opening side panel:', error);
      }
    }
  } else if (info.menuItemId === 'getStyleAdvice') {
    // Store the selected image and open side panel for style advice
    if (info.srcUrl) {
      lastSelectedImage = {
        imageData: info.srcUrl,
        imageUrl: info.srcUrl,
        timestamp: Date.now()
      };
      
      // Open the side panel
      try {
        await chrome.sidePanel.open({ tabId: tab.id });
        logger.success('Side panel opened for style advice');
      } catch (error) {
        logger.error('Error opening side panel:', error);
      }
    }
  } else if (info.menuItemId === 'openSidePanel') {
    // Just open the side panel
    try {
      await chrome.sidePanel.open({ tabId: tab.id });
      logger.success('Side panel opened from context menu');
    } catch (error) {
      logger.error('Error opening side panel:', error);
    }
  }
});
