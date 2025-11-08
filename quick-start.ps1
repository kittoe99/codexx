# Kubernetes Local Setup - Quick Start Script
# Run this script as Administrator

Write-Host "=== Kubernetes Local Setup Script ===" -ForegroundColor Cyan
Write-Host ""

# Check if running as Administrator
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "ERROR: This script must be run as Administrator!" -ForegroundColor Red
    Write-Host "Right-click PowerShell and select Run as Administrator" -ForegroundColor Yellow
    exit 1
}

Write-Host "Checking prerequisites..." -ForegroundColor Yellow
Write-Host ""

# Check if Docker is installed
$dockerInstalled = Get-Command docker -ErrorAction SilentlyContinue
if ($dockerInstalled) {
    Write-Host "[OK] Docker is installed" -ForegroundColor Green
    docker --version
} else {
    Write-Host "[X] Docker is not installed" -ForegroundColor Red
    Write-Host "    Please install Docker Desktop from: https://www.docker.com/products/docker-desktop/" -ForegroundColor Yellow
}

Write-Host ""

# Check if kubectl is installed
$kubectlInstalled = Get-Command kubectl -ErrorAction SilentlyContinue
if ($kubectlInstalled) {
    Write-Host "[OK] kubectl is installed" -ForegroundColor Green
    kubectl version --client --short 2>$null
} else {
    Write-Host "[X] kubectl is not installed" -ForegroundColor Red
    Write-Host "    Installing kubectl..." -ForegroundColor Yellow
    
    # Try winget first
    $wingetInstalled = Get-Command winget -ErrorAction SilentlyContinue
    if ($wingetInstalled) {
        Write-Host "    Using winget to install kubectl..." -ForegroundColor Cyan
        winget install Kubernetes.kubectl
    } else {
        Write-Host "    Please install kubectl manually or use Chocolatey:" -ForegroundColor Yellow
        Write-Host "    choco install kubernetes-cli" -ForegroundColor White
    }
}

Write-Host ""

# Check if Minikube is installed
$minikubeInstalled = Get-Command minikube -ErrorAction SilentlyContinue
if ($minikubeInstalled) {
    Write-Host "[OK] Minikube is installed" -ForegroundColor Green
    minikube version --short 2>$null
} else {
    Write-Host "[i] Minikube is not installed (optional)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== Setup Options ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Choose your preferred local Kubernetes setup:" -ForegroundColor White
Write-Host ""
Write-Host "1. Docker Desktop with Kubernetes (Recommended)" -ForegroundColor Green
Write-Host "   - Easiest to set up and use" -ForegroundColor Gray
Write-Host "   - Integrates with Docker" -ForegroundColor Gray
Write-Host "   - Good for development" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Minikube" -ForegroundColor Yellow
Write-Host "   - More features and flexibility" -ForegroundColor Gray
Write-Host "   - Better for learning Kubernetes" -ForegroundColor Gray
Write-Host "   - Supports multiple drivers" -ForegroundColor Gray
Write-Host ""

$choice = Read-Host 'Enter your choice (1 or 2)'

if ($choice -eq '1') {
    Write-Host ""
    Write-Host "=== Docker Desktop Setup ===" -ForegroundColor Cyan
    Write-Host ""
    
    if (-not $dockerInstalled) {
        Write-Host "Please install Docker Desktop first:" -ForegroundColor Yellow
        Write-Host "1. Download from: https://www.docker.com/products/docker-desktop/" -ForegroundColor White
        Write-Host "2. Install and restart your computer" -ForegroundColor White
        Write-Host "3. Open Docker Desktop" -ForegroundColor White
        Write-Host "4. Go to Settings > Kubernetes" -ForegroundColor White
        Write-Host "5. Enable Kubernetes and click Apply and Restart" -ForegroundColor White
    } else {
        Write-Host "Docker is installed. To enable Kubernetes:" -ForegroundColor Green
        Write-Host "1. Open Docker Desktop" -ForegroundColor White
        Write-Host "2. Click the Settings icon (gear)" -ForegroundColor White
        Write-Host "3. Navigate to Kubernetes" -ForegroundColor White
        Write-Host "4. Check Enable Kubernetes" -ForegroundColor White
        Write-Host "5. Click Apply and Restart" -ForegroundColor White
        Write-Host "6. Wait 5-10 minutes for Kubernetes to start" -ForegroundColor White
        Write-Host ""
        Write-Host "After Kubernetes starts, verify with:" -ForegroundColor Yellow
        Write-Host "  kubectl cluster-info" -ForegroundColor White
        Write-Host "  kubectl get nodes" -ForegroundColor White
    }
    
} elseif ($choice -eq '2') {
    Write-Host ""
    Write-Host "=== Minikube Setup ===" -ForegroundColor Cyan
    Write-Host ""
    
    if (-not $minikubeInstalled) {
        Write-Host "Installing Minikube..." -ForegroundColor Yellow
        
        $wingetInstalled = Get-Command winget -ErrorAction SilentlyContinue
        if ($wingetInstalled) {
            Write-Host "Using winget to install Minikube..." -ForegroundColor Cyan
            winget install Kubernetes.minikube
        } else {
            Write-Host "Please install Minikube manually:" -ForegroundColor Yellow
            Write-Host "  choco install minikube" -ForegroundColor White
            Write-Host "OR download from: https://minikube.sigs.k8s.io/docs/start/" -ForegroundColor White
        }
    }
    
    Write-Host ""
    Write-Host "Starting Minikube cluster..." -ForegroundColor Yellow
    
    if ($dockerInstalled) {
        Write-Host "Using Docker driver..." -ForegroundColor Cyan
        minikube start --driver=docker
    } else {
        Write-Host "Using default driver..." -ForegroundColor Cyan
        minikube start
    }
    
    Write-Host ""
    Write-Host "Verifying Minikube cluster..." -ForegroundColor Yellow
    minikube status
    
} else {
    Write-Host "Invalid choice. Please run the script again and select 1 or 2." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "=== Next Steps ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Verify your cluster is running:" -ForegroundColor White
Write-Host "   kubectl cluster-info" -ForegroundColor Gray
Write-Host "   kubectl get nodes" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Try deploying a test application:" -ForegroundColor White
Write-Host "   kubectl create deployment hello-world --image=nginx" -ForegroundColor Gray
Write-Host "   kubectl get pods" -ForegroundColor Gray
Write-Host ""
Write-Host "3. Read the full setup guide:" -ForegroundColor White
Write-Host "   LOCAL_SETUP_GUIDE.md" -ForegroundColor Gray
Write-Host ""
Write-Host "Setup script completed!" -ForegroundColor Green
