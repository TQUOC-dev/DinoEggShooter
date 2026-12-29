# Mở cổng Firewall mạng nội bộ cho Dino Egg Studio (HTTP 8765 & UDP 8766)
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Start-Process powershell -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit
}

$rules = @(
    @{ Name = "DinoEggStudio-HTTP"; Proto = "TCP"; Port = 8765 },
    @{ Name = "DinoEggStudio-UDP";  Proto = "UDP"; Port = 8766 }
)

foreach ($r in $rules) {
    Get-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue
    New-NetFirewallRule -DisplayName $r.Name -Direction Inbound -Action Allow -Protocol $r.Proto -LocalPort $r.Port -Profile Private,Domain | Out-Null
    Write-Host "Da mo cong $($r.Proto)/$($r.Port) ($($r.Name))"
}

Write-Host "Hoan tat! Dien thoai cung Wi-Fi da co the ket noi Dino Egg Studio."
Start-Sleep -Seconds 3
