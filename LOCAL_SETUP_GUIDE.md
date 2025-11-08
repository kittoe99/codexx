# Local Kubernetes Setup Guide for Windows

## Overview
This guide will help you set up Kubernetes locally on Windows. We'll cover two popular options:
1. **Docker Desktop with Kubernetes** (Recommended - Easiest)
2. **Minikube** (Alternative option)

---

## Option 1: Docker Desktop with Kubernetes (Recommended)

### Prerequisites
- Windows 10/11 Pro, Enterprise, or Education (64-bit)
- WSL 2 enabled
- At least 4GB RAM available for Docker

### Step 1: Install Docker Desktop

1. Download Docker Desktop from: https://www.docker.com/products/docker-desktop/
2. Run the installer and follow the prompts
3. During installation, ensure "Use WSL 2 instead of Hyper-V" is selected
4. Restart your computer when prompted

### Step 2: Enable Kubernetes in Docker Desktop

1. Open Docker Desktop
2. Click the Settings icon (gear icon in top right)
3. Navigate to **Kubernetes** in the left sidebar
4. Check **Enable Kubernetes**
5. Click **Apply & Restart**
6. Wait for Kubernetes to start (this may take 5-10 minutes)

### Step 3: Install kubectl

Open PowerShell as Administrator and run:

```powershell
# Using Chocolatey (if you have it)
choco install kubernetes-cli

# OR using winget
winget install Kubernetes.kubectl

# OR manual installation
curl.exe -LO "https://dl.k8s.io/release/v1.28.0/bin/windows/amd64/kubectl.exe"
# Move kubectl.exe to a directory in your PATH (e.g., C:\Windows\System32)
```

### Step 4: Verify Installation

```powershell
# Check kubectl version
kubectl version --client

# Check cluster info
kubectl cluster-info

# Check nodes
kubectl get nodes
```

You should see a single node named `docker-desktop` with status `Ready`.

---

## Option 2: Minikube

### Prerequisites
- Hyper-V or VirtualBox installed
- At least 2GB RAM available

### Step 1: Install Minikube

Open PowerShell as Administrator:

```powershell
# Using Chocolatey
choco install minikube

# OR using winget
winget install Kubernetes.minikube

# OR manual installation
New-Item -Path 'c:\' -Name 'minikube' -ItemType Directory -Force
Invoke-WebRequest -OutFile 'c:\minikube\minikube.exe' -Uri 'https://github.com/kubernetes/minikube/releases/latest/download/minikube-windows-amd64.exe' -UseBasicParsing
$oldPath = [Environment]::GetEnvironmentVariable('Path', [EnvironmentVariableTarget]::Machine)
if ($oldPath.Split(';') -inotcontains 'C:\minikube'){
  [Environment]::SetEnvironmentVariable('Path', $('{0};C:\minikube' -f $oldPath), [EnvironmentVariableTarget]::Machine)
}
```

### Step 2: Install kubectl (if not already installed)

```powershell
# Using Chocolatey
choco install kubernetes-cli

# OR using winget
winget install Kubernetes.kubectl
```

### Step 3: Start Minikube

```powershell
# Start minikube with default settings
minikube start

# OR specify driver (if you have Docker Desktop installed)
minikube start --driver=docker

# OR with Hyper-V
minikube start --driver=hyperv
```

### Step 4: Verify Installation

```powershell
# Check minikube status
minikube status

# Check kubectl
kubectl get nodes

# Access Kubernetes dashboard
minikube dashboard
```

---

## Common Commands

### Cluster Management

```powershell
# Get cluster information
kubectl cluster-info

# View all nodes
kubectl get nodes

# View all namespaces
kubectl get namespaces

# View all pods in all namespaces
kubectl get pods --all-namespaces
```

### Docker Desktop Specific

```powershell
# Switch context (if you have multiple clusters)
kubectl config get-contexts
kubectl config use-context docker-desktop
```

### Minikube Specific

```powershell
# Start minikube
minikube start

# Stop minikube
minikube stop

# Delete minikube cluster
minikube delete

# SSH into minikube
minikube ssh

# Open Kubernetes dashboard
minikube dashboard

# Get minikube IP
minikube ip
```

---

## Testing Your Setup

Create a test deployment to verify everything works:

```powershell
# Create a simple nginx deployment
kubectl create deployment nginx --image=nginx

# Expose it as a service
kubectl expose deployment nginx --port=80 --type=NodePort

# Check the deployment
kubectl get deployments
kubectl get pods
kubectl get services

# For Docker Desktop, forward the port
kubectl port-forward service/nginx 8080:80
# Then visit http://localhost:8080

# Clean up
kubectl delete deployment nginx
kubectl delete service nginx
```

---

## Troubleshooting

### Docker Desktop Issues

1. **Kubernetes won't start**: 
   - Reset Kubernetes from Docker Desktop settings
   - Ensure WSL 2 is properly installed: `wsl --list --verbose`

2. **kubectl not found**:
   - Restart PowerShell after installation
   - Check PATH environment variable

### Minikube Issues

1. **Minikube won't start**:
   - Check virtualization is enabled in BIOS
   - Try different driver: `minikube start --driver=hyperv`

2. **Slow performance**:
   - Allocate more resources: `minikube start --cpus=4 --memory=8192`

---

## Next Steps

1. **Learn kubectl basics**: https://kubernetes.io/docs/reference/kubectl/cheatsheet/
2. **Deploy sample applications**: https://kubernetes.io/docs/tutorials/
3. **Explore Helm** (Kubernetes package manager): https://helm.sh/
4. **Set up a local registry** for your container images

---

## Useful Resources

- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [Docker Desktop Documentation](https://docs.docker.com/desktop/)
- [Minikube Documentation](https://minikube.sigs.k8s.io/docs/)
- [kubectl Cheat Sheet](https://kubernetes.io/docs/reference/kubectl/cheatsheet/)
