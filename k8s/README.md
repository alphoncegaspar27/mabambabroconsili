# Mabamba on Minikube

These manifests run PostgreSQL, Django, and the React/Nginx frontend in a
`mabamba` namespace. PostgreSQL data and uploaded media use persistent volume
claims. The frontend service exposes the site through NodePort `30080`.

## 1. Create the local Kubernetes secret

Run this from the project root. It reads the existing environment files without
printing their values:

```sh
kubectl create namespace mabamba --dry-run=client -o yaml | kubectl apply -f -
kubectl create secret generic mabamba-secrets \
  --namespace mabamba \
  --from-env-file=.env \
  --from-env-file=backend/.env \
  --dry-run=client -o yaml | kubectl apply -f -
```

The secret needs `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and
`DJANGO_SECRET_KEY`. Do not commit a generated Secret YAML file.

## 2. Build the app images into Minikube

Run from the project root:

```sh
minikube image build -t mabamba-backend:1.0 -f backend/Dockerfile backend
minikube image build -t mabamba-frontend:1.0 -f frontend/Dockerfile frontend
```

The manifests use `imagePullPolicy: Never`, so these two images must exist in
Minikube's container runtime. `minikube image build` builds them there directly.

## 3. Deploy and wait for readiness

```sh
kubectl apply -f k8s/minikube.yaml
kubectl rollout status statefulset/postgres -n mabamba
kubectl rollout status deployment/backend -n mabamba
kubectl rollout status deployment/frontend -n mabamba
```

Open the application with:

```sh
minikube service frontend -n mabamba --url
```

Use the URL printed by Minikube. The Django admin is at `/kuku/`.

Useful commands:

```sh
kubectl get pods,services,pvc -n mabamba
kubectl logs deployment/backend -n mabamba
kubectl logs statefulset/postgres -n mabamba
```

To remove the workloads while keeping the database and uploads, delete the
namespace's deployments and services but retain its PVCs. Deleting the
namespace also deletes those claims.
