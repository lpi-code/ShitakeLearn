# Local LLM Setup Guide

This guide explains how to use local LLMs (Large Language Models) with the Anki Card Generator instead of OpenAI's API.

## 🏠 Benefits of Local LLMs

- **Privacy**: Your data never leaves your computer
- **Cost**: No API costs after initial setup
- **Speed**: Fast response times (depending on hardware)
- **Offline**: Works without internet connection
- **Customization**: Full control over the model

## 🔧 Setup Options

### Option 1: Ollama (Recommended)

Ollama is the easiest way to run local LLMs on macOS, Linux, and Windows.

#### Installation

**macOS:**
```bash
brew install ollama
```

**Linux:**
```bash
curl -fsSL https://ollama.ai/install.sh | sh
```

**Windows:**
Download from [ollama.ai](https://ollama.ai/download)

#### Usage

1. **Start Ollama service:**
   ```bash
   ollama serve
   ```

2. **Download a model:**
   ```bash
   ollama pull llama2
   # or
   ollama pull mistral
   # or
   ollama pull codellama
   ```

3. **Configure Anki Generator:**
   - API Key: `ollama` (or any string)
   - API Endpoint: `http://localhost:11434/v1/chat/completions`
   - Model: `llama2` (or your chosen model)

### Option 2: LM Studio

LM Studio provides a user-friendly interface for local LLMs.

#### Installation

1. Download from [lmstudio.ai](https://lmstudio.ai/)
2. Install and launch the application

#### Usage

1. **Download a model** through the LM Studio interface
2. **Start the local server** in LM Studio
3. **Configure Anki Generator:**
   - API Key: `lm-studio` (or any string)
   - API Endpoint: `http://localhost:1234/v1/chat/completions`
   - Model: Use the model name from LM Studio

### Option 3: Text Generation WebUI

For advanced users who want more control.

#### Installation

```bash
git clone https://github.com/oobabooga/text-generation-webui.git
cd text-generation-webui
pip install -r requirements.txt
```

#### Usage

1. **Launch the web UI:**
   ```bash
   python server.py --api --listen
   ```

2. **Configure Anki Generator:**
   - API Key: `text-generation-webui` (or any string)
   - API Endpoint: `http://localhost:5000/v1/chat/completions`
   - Model: Use the model name from the interface

### Option 4: OpenAI-Compatible APIs

Many services provide OpenAI-compatible APIs:

#### Examples:
- **Anthropic Claude**: `https://api.anthropic.com/v1/messages`
- **Google Gemini**: `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent`
- **Azure OpenAI**: `https://your-resource.openai.azure.com/openai/deployments/your-deployment/chat/completions?api-version=2023-05-15`
- **OpenRouter**: `https://openrouter.ai/api/v1/chat/completions`

## 📝 Configuration Examples

### Ollama with Llama2
```
API Key: ollama
API Endpoint: http://localhost:11434/v1/chat/completions
Model: llama2
```

### LM Studio with Mistral
```
API Key: lm-studio
API Endpoint: http://localhost:1234/v1/chat/completions
Model: mistral-7b-instruct
```

### Custom OpenAI-Compatible Service
```
API Key: your-api-key-here
API Endpoint: https://your-service.com/v1/chat/completions
Model: your-model-name
```

## 🔧 Command Line Usage

You can also use local LLMs from the command line:

```bash
# Using Ollama
python chatgpt_processor.py document.pdf \
  --api-key "ollama" \
  --api-endpoint "http://localhost:11434/v1/chat/completions" \
  --model "llama2" \
  --language "French"

# Using LM Studio
python chatgpt_processor.py document.pdf \
  --api-key "lm-studio" \
  --api-endpoint "http://localhost:1234/v1/chat/completions" \
  --model "mistral-7b-instruct" \
  --language "English"
```

## 🚀 Performance Tips

### Hardware Requirements

**Minimum:**
- 8GB RAM
- CPU: Any modern processor

**Recommended:**
- 16GB+ RAM
- GPU: NVIDIA RTX 3060 or better (for faster inference)
- Storage: 10GB+ free space for models

### Optimization

1. **Model Selection**: Smaller models (7B parameters) are faster but less capable
2. **Batch Processing**: Process multiple files in one session
3. **Memory**: Close other applications to free up RAM
4. **GPU**: Use GPU acceleration when available

## 🐛 Troubleshooting

### Common Issues

**"Connection refused" error:**
- Make sure the local LLM service is running
- Check the endpoint URL is correct
- Verify the port number

**"Model not found" error:**
- Ensure the model is downloaded
- Check the model name matches exactly
- Restart the local LLM service

**Slow performance:**
- Try a smaller model
- Close other applications
- Check if GPU acceleration is enabled

**Out of memory errors:**
- Use a smaller model
- Increase system RAM
- Enable model quantization

### Getting Help

1. Check the local LLM service logs
2. Verify the API endpoint is accessible: `curl http://localhost:11434/v1/models`
3. Test with a simple API call first
4. Check the model documentation

## 📚 Recommended Models

### For General Use
- **Llama 2 7B**: Good balance of speed and quality
- **Mistral 7B**: Fast and efficient
- **CodeLlama**: Great for technical content

### For High Quality
- **Llama 2 13B**: Better quality, slower
- **Llama 3**: Latest generation, excellent quality

### For Speed
- **TinyLlama**: Very fast, basic quality
- **Phi-2**: Microsoft's efficient model

## 🔒 Security Notes

- Local LLMs keep your data private
- No data is sent to external servers
- Models are downloaded once and stored locally
- API keys for local services are not required (use any string)

## 💡 Tips for Best Results

1. **Prompt Engineering**: Local LLMs may need more specific prompts
2. **Model Size**: Larger models generally produce better results
3. **Context Length**: Be aware of model context limits
4. **Temperature**: Adjust for more creative or focused outputs
5. **Iteration**: Test different models to find what works best for your use case

Happy generating with your local LLM! 🎉

