$ErrorActionPreference = 'Stop'

$file = Join-Path (Get-Location) 'src\store\StoreHome.jsx'

if (-not (Test-Path -LiteralPath $file)) {
    throw "StoreHome.jsx was not found. Open PowerShell in your valuedam-b1 project folder first."
}

$content = Get-Content -LiteralPath $file -Raw

# Refuse to run if this update has already been applied.
if ($content.Contains('function CmsLink({ url, className, children, ...props })')) {
    throw "CmsLink is already present. No changes were made."
}

# 1. Add the safe CMS link component immediately before isCurrentlyScheduled.
$helperMarker = 'function isCurrentlyScheduled(item, now = Date.now()) {'
$helper = @'
function CmsLink({ url, className, children, ...props }) {
  const destination = String(url || '').trim();

  if (!destination) return null;

  // Internal Valuedam application routes.
  if (destination.startsWith('/') && !destination.startsWith('//')) {
    return (
      <Link to={destination} className={className} {...props}>
        {children}
      </Link>
    );
  }

  // In-page anchors.
  if (destination.startsWith('#')) {
    return (
      <a href={destination} className={className} {...props}>
        {children}
      </a>
    );
  }

  // External websites.
  const externalUrl = safeWebUrl(destination, false);

  if (!externalUrl) return null;

  return (
    <a
      href={externalUrl}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
    </a>
  );
}

'@

if (-not $content.Contains($helperMarker)) {
    throw "Could not find the expected helper insertion point. No changes were made."
}
$content = $content.Replace($helperMarker, $helper + $helperMarker)

# 2. Replace the CMS banner CTA.
$oldBanner = @'
                    <Link className="vdh-cms-hero-button" to={buttonUrl}>
                      {banner.button_text}
                      <ArrowRight size={17} />
                    </Link>
'@
$newBanner = @'
                    <CmsLink className="vdh-cms-hero-button" url={buttonUrl}>
                      {banner.button_text}
                      <ArrowRight size={17} />
                    </CmsLink>
'@

if (-not $content.Contains($oldBanner)) {
    throw "Could not find the expected CMS banner link. No changes were written."
}
$content = $content.Replace($oldBanner, $newBanner)

# 3. Replace the CMS section CTA.
$oldSectionButton = @'
                    <Link
                      className="vdh-cms-inline-button"
                      to={buttonUrl}
                    >
                      {content.button_text}
                      <ArrowRight size={16} />
                    </Link>
'@
$newSectionButton = @'
                    <CmsLink
                      className="vdh-cms-inline-button"
                      url={buttonUrl}
                    >
                      {content.button_text}
                      <ArrowRight size={16} />
                    </CmsLink>
'@

if (-not $content.Contains($oldSectionButton)) {
    throw "Could not find the expected CMS section button. No changes were written."
}
$content = $content.Replace($oldSectionButton, $newSectionButton)

# 4. Replace CMS item links.
$oldItemLink = @'
                        <Link
                          key={item.id || index}
                          to={itemUrl}
                        >
                          {itemContent}
                        </Link>
'@
$newItemLink = @'
                        <CmsLink
                          key={item.id || index}
                          url={itemUrl}
                        >
                          {itemContent}
                        </CmsLink>
'@

if (-not $content.Contains($oldItemLink)) {
    throw "Could not find the expected CMS item link. No changes were written."
}
$content = $content.Replace($oldItemLink, $newItemLink)

# Confirm all intended changes are present before writing.
if (-not $content.Contains('function CmsLink({ url, className, children, ...props })') -or
    -not $content.Contains('<CmsLink className="vdh-cms-hero-button" url={buttonUrl}>') -or
    -not $content.Contains('className="vdh-cms-inline-button"') -or
    -not $content.Contains('key={item.id || index}')) {
    throw "Post-update verification failed. The original file has not been changed."
}

$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = "$file.backup-$timestamp"
Copy-Item -LiteralPath $file -Destination $backup

Set-Content -LiteralPath $file -Value $content -Encoding UTF8

Write-Host ''
Write-Host 'SUCCESS: StoreHome.jsx has been updated.' -ForegroundColor Green
Write-Host "Updated file: $file"
Write-Host "Backup file:  $backup"
Write-Host ''
Write-Host 'Next run: npm run build' -ForegroundColor Cyan
