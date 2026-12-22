<#
.SYNOPSIS
  One-time setup that makes the live app ready for the pilot. Run it once, before inviting anyone.

.DESCRIPTION
  1. Creates an Azure Files share and mounts it at /mnt/data, so sign-ups, check-ins and client
     lists survive deploys (SAMPURNA_DB=/mnt/data/sampurna.db).
  2. Limits the app to one replica: SQLite on a network share must have a single writer.
  3. With -AdminToken only: creates PILOT_ADMIN_TOKEN, which the team needs to read sign-ups.
     It is printed once. Run it later with -AdminToken alone to add or replace the token.

  Storage: .\scripts\setup_pilot_azure.ps1 -StorageAccount <name>   (small monthly cost, Standard_LRS)
  Token:   .\scripts\setup_pilot_azure.ps1 -AdminToken
  Needs the Azure CLI, signed in (az login).
#>
param(
  [string]$App = "sampurna-ai",
  [string]$ResourceGroup = "sampurna-ai-rg",
  [string]$Environment = "sampurna-env",
  [string]$StorageAccount,  # 3-24 lowercase letters and digits, globally unique
  [string]$Share = "sampurna-data",
  [switch]$AdminToken
)
$ErrorActionPreference = "Stop"
function Invoke-Az {
  $out = & az @args
  if ($LASTEXITCODE -ne 0) { throw "az $($args[0..2] -join ' ') failed" }
  $out
}

if (-not $StorageAccount -and -not $AdminToken) { throw "Give -StorageAccount <name>, -AdminToken, or both." }

if ($StorageAccount) {
  $current = Invoke-Az containerapp show -n $App -g $ResourceGroup -o json | Out-String | ConvertFrom-Json
  if ($current.properties.template.volumes) { throw "$App already has a volume. Check it in the Azure portal before running this again." }

  $location = Invoke-Az group show -n $ResourceGroup --query location -o tsv
  Write-Host "Creating storage account $StorageAccount in $location ..."
  Invoke-Az storage account create -n $StorageAccount -g $ResourceGroup -l $location --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false -o none
  Invoke-Az storage share-rm create --storage-account $StorageAccount -g $ResourceGroup -n $Share --quota 5 -o none
  $key = Invoke-Az storage account keys list -n $StorageAccount -g $ResourceGroup --query "[0].value" -o tsv
  Invoke-Az containerapp env storage set -n $Environment -g $ResourceGroup --storage-name $Share --azure-file-account-name $StorageAccount --azure-file-account-key $key --azure-file-share-name $Share --access-mode ReadWrite -o none

  # Change only the volume, its mount, one setting and the replica limit; keep the rest of the template.
  $t = $current.properties.template
  $t | Add-Member -Force volumes @(@{ name = "data"; storageType = "AzureFile"; storageName = $Share; mountOptions = "nobrl" })
  $c = $t.containers[0]
  $c | Add-Member -Force volumeMounts @(@{ volumeName = "data"; mountPath = "/mnt/data" })
  $c.env = @($c.env | Where-Object { $_.name -ne "SAMPURNA_DB" }) + @(@{ name = "SAMPURNA_DB"; value = "/mnt/data/sampurna.db" })
  $t.scale.maxReplicas = 1
  $t.revisionSuffix = ""
  $file = Join-Path ([IO.Path]::GetTempPath()) "sampurna-app.json"
  try {
    # JSON is valid YAML, which is what --yaml reads.
    [IO.File]::WriteAllText($file, (@{ properties = @{ template = $t } } | ConvertTo-Json -Depth 30))
    Invoke-Az containerapp update -n $App -g $ResourceGroup --yaml $file -o none
  } finally {
    Remove-Item $file -ErrorAction SilentlyContinue
  }
  Write-Host "Storage is set up. /api/health should show pilot.data_survives_deploys = true."
}

if ($AdminToken) {
  $bytes = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $token = -join ($bytes | ForEach-Object { $_.ToString("x2") })
  Invoke-Az containerapp secret set -n $App -g $ResourceGroup --secrets "pilot-admin-token=$token" -o none
  # The new revision name makes the app restart, so a replaced token takes effect at once.
  Invoke-Az containerapp update -n $App -g $ResourceGroup --set-env-vars "PILOT_ADMIN_TOKEN=secretref:pilot-admin-token" --revision-suffix ("t" + (Get-Date -Format "MMddHHmmss")) -o none
  Write-Host "/api/health should show pilot.signups_readable = true."
  Write-Host "PILOT_ADMIN_TOKEN (save it in a password manager; it is not shown again):"
  Write-Host $token
}
