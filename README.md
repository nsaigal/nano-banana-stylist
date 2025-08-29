# 🍌 Nano Banana AI Stylist

This project features a Chrome extension demo that uses Google's Gemini 2.5 Flash AI model to create realistic virtual try-on experiences. Upload your photo, select clothing items from any website, and see how outfits look on you with AI-generated images.

## Demo Video

![Nano Banana AI Try-On Demo](demo.gif)

## Features

- **AI-Powered Try-On**: Generate realistic images of you wearing any clothing item
- **Universal Compatibility**: Works on any website with clothing images
- **Website Integration**: Apply AI images directly to shopping websites

## How It Works

1. **Upload Your Photo**: Add a profile picture in the extension options
2. **Navigate to Any Site**: Go to any clothing website (Zara, H&M, etc.)
3. **Select Clothing**: Click the extension icon and select any clothing image
4. **Add Instructions**: Describe how you want the outfit to look
5. **Generate & Try-On**: AI creates a realistic image of you wearing the clothing
6. **Apply to Website**: See the result directly on the shopping page

## Installation

### Prerequisites
- Google Chrome 114 or later
- Google Gemini API key (free tier available)

### Step 1: Get Your Gemini API Key
1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the generated API key (starts with "AI...")

### Step 2: Install the Extension
1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked"
5. Select the folder containing the extension files

### Step 3: Configure
1. Click the extension icon in your toolbar
2. Click the gear icon to open options
3. Paste your Gemini API key and click "Save"
4. Optionally upload a profile photo for more personalized results

## Usage

### Basic Try-On
1. **Activate**: Click the extension icon on any website
2. **Select Image**: Click "Select Image on This Page" and choose clothing
3. **Add Prompt**: Describe your desired style (e.g., "Make this dress blue")
4. **Generate**: Click "Generate Image" and wait for AI processing
5. **View Result**: See the AI-generated image and apply it to the website

## Supported Websites

The extension works on **any website** with clothing images, including:
- Zara, H&M, Uniqlo, ASOS
- Amazon, eBay, Etsy, Shopify
- Social media platforms
- Personal blogs and portfolios
- Any site with clothing images

### Architecture
```
├── background.js          # Service worker for API communication
├── content.js            # Content script for image selection
├── sidepanel.js          # Side panel interface logic
├── options.js            # Settings and configuration
├── manifest.json         # Extension configuration
└── UI Components        # HTML/CSS for interfaces
```

### Privacy

Everything is stored locally in your browser and securely sent to Google via Gemini's API.

## Troubleshooting

### Common Issues

**Extension Not Working**
- Ensure you're on a website with images
- Check that your API key is set in options
- Verify the extension is enabled in Chrome

**Image Selection Fails**
- Refresh the page and try again
- Some sites block image selection - try using image URL instead
- Check browser console for error messages
- Ensure images are fully loaded before selecting

## 📄 License

This project is open source and available under the MIT License.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit issues, feature requests, or pull requests.