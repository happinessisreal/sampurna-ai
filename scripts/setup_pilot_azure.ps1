<#
.SYNOPSIS
  One-time setup that makes the live app ready for the pilot. Run it once, before inviting anyone.

.DESCRIPTION
  1. Creates a private storage account that holds the pilot database, so sign-ups, check-ins and
     client lists survive deploys. Overwritten copies can be recovered for 14 days.
  2. Gives the app an address (PILOT_DB_URL, kept as a secret) that opens only that one file.
     It stops working after a year: run the script again with the same name before then.
  3. With -AdminToken only: creates PILOT_ADMIN_TOKEN, which the team needs to read sign-ups.
     It is printed once. Run it later with -AdminToken alone to add or replace the token.

  Storage: .\scripts\setup_pilot_azure.ps1 -StorageAccount <name>   (small monthly cost, Standard_LRS)
  Token:   .\scripts\setup_pilot_azure.ps1 -AdminToken
  Needs the Azure CLI, signed in (az login).
#>
param(
  [string]$App = "sampurna-ai",
  [string]$ResourceGroup = "sampurna-ai-rg",
  [string]$StorageAccount,  # 3-24 lowercase letters and digits, globally unique
  [string]$Container = "pilot",
  [switch]$AdminToken
)
$ErrorActionPreference = "Stop"
function Invoke-Az {
  $out = & az @args
  if ($LASTEXITCODE -ne 0) { throw "az $($args[0..2] -join ' ') failed" }
  $out
}

# Just after a secret is saved, Azure can briefly report the app without its containers, and "update" then crashes.
function Wait-App {
  foreach ($i in 1..24) {
    $a = Invoke-Az containerapp show -n $App -g $ResourceGroup -o json | Out-String | ConvertFrom-Json
    if ($a.properties.provisioningState -eq "Succeeded" -and $a.properties.template.containers) { return }
    Start-Sleep 5
  }
  throw "$App did not settle in two minutes. Check it in the Azure portal, then run this again."
}
$stamp = Get-Date -Format "yyyyMMddHHmmss"  # a changed setting restarts the app, so a renewed secret is picked up

if (-not $StorageAccount -and -not $AdminToken) { throw "Give -StorageAccount <name>, -AdminToken, or both." }

if ($StorageAccount) {
  $location = Invoke-Az group show -n $ResourceGroup --query location -o tsv
  Write-Host "Setting up storage account $StorageAccount in $location ..."
  Invoke-Az provider register -n Microsoft.Storage --wait -o none
  Invoke-Az storage account create -n $StorageAccount -g $ResourceGroup -l $location --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false -o none
  Invoke-Az storage account blob-service-properties update --account-name $StorageAccount -g $ResourceGroup --enable-delete-retention true --delete-retention-days 14 -o none
  $key = Invoke-Az storage account keys list -n $StorageAccount -g $ResourceGroup --query "[0].value" -o tsv
  Invoke-Az storage container create -n $Container --account-name $StorageAccount --account-key $key -o none
  $expiry = (Get-Date).ToUniversalTime().AddYears(1).ToString("yyyy-MM-ddTHH:mmZ")
  $sas = Invoke-Az storage blob generate-sas --account-name $StorageAccount --account-key $key -c $Container -n sampurna.db --permissions rcw --expiry $expiry --https-only -o tsv
  # The address contains "&", which az on Windows cannot take on the command line, so pass it in a file.
  $file = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($file, "pilot-db-url=https://$StorageAccount.blob.core.windows.net/$Container/sampurna.db?$sas")
    Invoke-Az containerapp secret set -n $App -g $ResourceGroup --secrets "@$file" -o none
  } finally {
    Remove-Item $file -ErrorAction SilentlyContinue
  }
  Wait-App
  Invoke-Az containerapp update -n $App -g $ResourceGroup --set-env-vars "PILOT_DB_URL=secretref:pilot-db-url" "PILOT_DB_SET=$stamp" -o none
  Write-Host "Storage is set up until $expiry. /api/health should show pilot.data_survives_deploys = true."
}

if ($AdminToken) {
  $bytes = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $token = -join ($bytes | ForEach-Object { $_.ToString("x2") })
  Invoke-Az containerapp secret set -n $App -g $ResourceGroup --secrets "pilot-admin-token=$token" -o none
  Wait-App
  Invoke-Az containerapp update -n $App -g $ResourceGroup --set-env-vars "PILOT_ADMIN_TOKEN=secretref:pilot-admin-token" "PILOT_TOKEN_SET=$stamp" -o none
  Write-Host "/api/health should show pilot.signups_readable = true."
  Write-Host "PILOT_ADMIN_TOKEN (save it in a password manager; it is not shown again):"
  Write-Host $token
}
