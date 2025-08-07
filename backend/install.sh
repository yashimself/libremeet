#!/bin/bash
# LibreMeet Backend Installation Script
# Handles system dependencies and Python package installation

set -e  # Exit on any error

echo "🚀 LibreMeet Backend Installation"
echo "=================================="

# Check if we're in a virtual environment
if [[ "$VIRTUAL_ENV" == "" ]]; then
    echo "⚠️  Warning: Not in a virtual environment"
    echo "   Consider creating one: python -m venv libremeet"
    echo "   Then activate it: source libremeet/bin/activate"
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to install system dependencies
install_system_deps() {
    echo "📦 Installing system dependencies..."
    
    if command_exists apt-get; then
        # Ubuntu/Debian
        echo "Detected Ubuntu/Debian system"
        sudo apt-get update
        sudo apt-get install -y \
            build-essential \
            cmake \
            pkg-config \
            python3-dev \
            python3-pip \
            python3-venv
    elif command_exists yum; then
        # CentOS/RHEL
        echo "Detected CentOS/RHEL system"
        sudo yum groupinstall -y "Development Tools"
        sudo yum install -y \
            cmake \
            pkg-config \
            python3-devel \
            python3-pip
    elif command_exists dnf; then
        # Fedora
        echo "Detected Fedora system"
        sudo dnf groupinstall -y "Development Tools"
        sudo dnf install -y \
            cmake \
            pkg-config \
            python3-devel \
            python3-pip
    elif command_exists brew; then
        # macOS
        echo "Detected macOS system"
        brew install cmake pkg-config
    else
        echo "❌ Unsupported system. Please install manually:"
        echo "   - build-essential (or equivalent)"
        echo "   - cmake"
        echo "   - pkg-config"
        echo "   - python3-dev (or equivalent)"
        exit 1
    fi
}

# Function to install Python packages
install_python_packages() {
    echo "🐍 Installing Python packages..."
    
    # Upgrade pip first
    python -m pip install --upgrade pip
    
    # Install packages without sentencepiece first
    pip install -r requirements.txt
    
    # Try to install sentencepiece separately
    echo "📦 Installing sentencepiece (may take a while)..."
    if pip install sentencepiece==0.1.99; then
        echo "✅ sentencepiece installed successfully"
    else
        echo "⚠️  sentencepiece installation failed"
        echo "   This is optional - the app will work without it"
        echo "   You can install it later with: pip install sentencepiece"
    fi
}

# Function to test installation
test_installation() {
    echo "🧪 Testing installation..."
    
    if python test_dependencies.py; then
        echo "✅ Installation test passed!"
    else
        echo "❌ Installation test failed"
        echo "Please check the errors above"
        exit 1
    fi
}

# Function to check Python version
check_python_version() {
    echo "🔍 Checking Python version..."
    
    # Get Python version
    python_version=$(python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
    echo "Python version: $python_version"
    
    # Parse version components
    major=$(echo $python_version | cut -d. -f1)
    minor=$(echo $python_version | cut -d. -f2)
    
    # Check if version is >= 3.8
    if [ "$major" -gt 3 ] || ([ "$major" -eq 3 ] && [ "$minor" -ge 8 ]); then
        echo "✅ Python version is compatible (3.8+)"
        return 0
    else
        echo "❌ Python 3.8+ is required"
        return 1
    fi
}

# Main installation process
main() {
    echo "🔍 Checking system requirements..."
    
    # Check Python version
    if ! check_python_version; then
        exit 1
    fi
    
    # Check if build tools are available
    if ! command_exists cmake || ! command_exists pkg-config; then
        echo "⚠️  Build tools not found"
        read -p "Install system dependencies? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            install_system_deps
        else
            echo "❌ Cannot proceed without build tools"
            exit 1
        fi
    else
        echo "✅ Build tools are available"
    fi
    
    # Install Python packages
    install_python_packages
    
    # Test installation
    test_installation
    
    echo ""
    echo "🎉 Installation completed successfully!"
    echo ""
    echo "Next steps:"
    echo "1. Start the server: python app.py"
    echo "2. Load the Chrome extension"
    echo "3. Join a Google Meet call"
    echo ""
    echo "For help, see README.md"
}

# Run main function
main "$@" 