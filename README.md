# Kubernetes Local Development Setup

This directory contains resources for setting up and managing Kubernetes locally on Windows.

## 📁 Files

- **LOCAL_SETUP_GUIDE.md** - Comprehensive guide for setting up Kubernetes locally
- **quick-start.ps1** - PowerShell script to automate the setup process
- **test-deployment.yaml** - Sample Kubernetes deployment to test your cluster
- **k8s-1-33-1-do-5-nyc1-1762102667351-kubeconfig.yaml** - Your DigitalOcean cluster config

## 🚀 Quick Start

### Option 1: Automated Setup (Recommended)

Run the quick start script as Administrator:

```powershell
# Right-click PowerShell and select "Run as Administrator"
cd C:\Users\User\Desktop\Kubernetes
.\quick-start.ps1
```

### Option 2: Manual Setup

Follow the detailed instructions in `LOCAL_SETUP_GUIDE.md`

## ✅ Verify Your Setup

After installation, verify your cluster is running:

```powershell
# Check cluster info
kubectl cluster-info

# Check nodes
kubectl get nodes

# Should show either 'docker-desktop' or 'minikube' as Ready
```

## 🧪 Test Your Cluster

Deploy the test application:

```powershell
# Apply the test deployment
kubectl apply -f test-deployment.yaml

# Check if pods are running
kubectl get pods

# Check the service
kubectl get services

# For Docker Desktop, access at: http://localhost:30080
# For Minikube, get the URL with: minikube service nginx-test-service --url
```

Clean up the test:

```powershell
kubectl delete -f test-deployment.yaml
```

## 🔄 Switching Between Clusters

If you have both local and remote clusters:

```powershell
# List all contexts
kubectl config get-contexts

# Switch to Docker Desktop
kubectl config use-context docker-desktop

# Switch to Minikube
kubectl config use-context minikube

# Switch to DigitalOcean cluster
kubectl config use-context do-nyc1-k8s-1-33-1-do-5-nyc1-1762102667351
```

## 📚 Common Commands

```powershell
# View all resources
kubectl get all

# View pods in all namespaces
kubectl get pods --all-namespaces

# Describe a resource
kubectl describe pod <pod-name>

# View logs
kubectl logs <pod-name>

# Execute command in pod
kubectl exec -it <pod-name> -- /bin/bash

# Port forward to local machine
kubectl port-forward <pod-name> 8080:80
```

## 🛠️ Troubleshooting

### Docker Desktop
- If Kubernetes won't start, reset it from Settings > Kubernetes > Reset Kubernetes Cluster
- Ensure WSL 2 is enabled: `wsl --list --verbose`

### Minikube
- Check status: `minikube status`
- View logs: `minikube logs`
- Restart: `minikube stop && minikube start`
- Delete and recreate: `minikube delete && minikube start`

## 📖 Learning Resources

- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [kubectl Cheat Sheet](https://kubernetes.io/docs/reference/kubectl/cheatsheet/)
- [Kubernetes Tutorials](https://kubernetes.io/docs/tutorials/)
- [Docker Desktop Kubernetes](https://docs.docker.com/desktop/kubernetes/)
- [Minikube Documentation](https://minikube.sigs.k8s.io/docs/)

## 🎯 Next Steps

1. Complete the setup using `quick-start.ps1` or the manual guide
2. Test your cluster with `test-deployment.yaml`
3. Explore Kubernetes tutorials and deploy your own applications
4. Learn about Helm for package management
5. Practice with different workload types (Deployments, StatefulSets, DaemonSets)

---

**Need help?** Check `LOCAL_SETUP_GUIDE.md` for detailed instructions and troubleshooting tips.
