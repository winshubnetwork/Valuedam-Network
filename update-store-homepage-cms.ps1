$ErrorActionPreference = 'Stop'

$target = Join-Path (Get-Location) 'src/pages/admin/StoreHomepageCMS.jsx'
if (-not (Test-Path -LiteralPath $target)) {
  throw "Could not find $target. Run this script from your valuedam-b1 project root."
}

$text = Get-Content -LiteralPath $target -Raw -Encoding UTF8
$backup = "$target.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"

function Replace-ExactlyOnce {
  param(
    [string]$Source,
    [string]$Old,
    [string]$New,
    [string]$Description
  )

  $count = ([regex]::Matches($Source, [regex]::Escape($Old))).Count
  if ($count -ne 1) {
    throw "Safe update stopped: expected one match for '$Description' but found $count. No file has been changed."
  }

  return $Source.Replace($Old, $New)
}

# 1. Add the placement options and default editor value.
$old = @'
const EMPTY_SECTION = {
  section_key: '',
  section_type: 'custom',
  title: '',
  subtitle: '',
  content: '{
  
}',
  is_enabled: true,
  sort_order: 0,
};
'@
$new = @'
const SECTION_PLACEMENTS = [
  { value: 'after_hero', label: 'After the hero banner' },
  { value: 'after_benefits', label: 'After the shopping benefits' },
  { value: 'after_categories', label: 'After shop-by-category (default)' },
  { value: 'after_promo', label: 'After the promotional banner' },
  { value: 'after_featured', label: 'After featured products' },
  { value: 'after_deals', label: 'After Deals Worth Discovering' },
  { value: 'after_new_arrivals', label: 'After New Arrivals' },
  { value: 'before_all_products', label: 'Immediately before all products' },
];

const EMPTY_SECTION = {
  section_key: '',
  section_type: 'custom',
  title: '',
  subtitle: '',
  content: '{
  
}',
  placement: 'after_categories',
  is_enabled: true,
  sort_order: 0,
};
'@
$text = Replace-ExactlyOnce $text $old $new 'section defaults'

# 2. Add placement helpers after the existing date formatter.
$old = @'
function formatDate(value) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toLocaleString();
}
'@
$new = @'
function formatDate(value) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toLocaleString();
}

function getSectionPlacement(item) {
  const content = item?.content && typeof item.content === 'object' && !Array.isArray(item.content)
    ? item.content
    : {};
  const value = safeText(content.placement);
  return SECTION_PLACEMENTS.some((option) => option.value === value)
    ? value
    : 'after_categories';
}

function getSectionPlacementLabel(item) {
  return SECTION_PLACEMENTS.find(
    (option) => option.value === getSectionPlacement(item)
  )?.label || 'After shop-by-category (default)';
}
'@
$text = Replace-ExactlyOnce $text $old $new 'placement helper functions'

# 3. Load the selected placement when editing a section.
$old = @'
      content: JSON.stringify(item.content || {}, null, 2),
      is_enabled: Boolean(item.is_enabled),
'@
$new = @'
      content: JSON.stringify(item.content || {}, null, 2),
      placement: getSectionPlacement(item),
      is_enabled: Boolean(item.is_enabled),
'@
$text = Replace-ExactlyOnce $text $old $new 'editing section placement'

# 4. Validate JSON and persist placement inside the existing JSONB content column.
$old = @'
      const content = parseJson(sectionForm.content, 'Section content');

      const payload = {
'@
$new = @'
      const content = parseJson(sectionForm.content, 'Section content');
      if (!content || typeof content !== 'object' || Array.isArray(content)) {
        throw new Error('Section content must be a JSON object.');
      }
      content.placement = sectionForm.placement || 'after_categories';

      const payload = {
'@
$text = Replace-ExactlyOnce $text $old $new 'persisting section placement'

# 5. Reorder sections only within the same status and homepage position.
$old = @'
    const current = [...sections]
      .filter((section) => section.status === item.status)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
'@
$new = @'
    const itemPlacement = getSectionPlacement(item);
    const current = [...sections]
      .filter(
        (section) =>
          section.status === item.status &&
          getSectionPlacement(section) === itemPlacement
      )
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
'@
$text = Replace-ExactlyOnce $text $old $new 'placement-aware section ordering'

# 6. Show placement in each section card.
$old = @'
                        <span>Type: {item.section_type}</span>
                        <span>Order: {item.sort_order ?? 0}</span>
'@
$new = @'
                        <span>Type: {item.section_type}</span>
                        <span>Position: {getSectionPlacementLabel(item)}</span>
                        <span>Order: {item.sort_order ?? 0}</span>
'@
$text = Replace-ExactlyOnce $text $old $new 'section position summary'

# 7. Add the placement selector to the section editor.
$old = @'
                  <div className="scms-field scms-span">
                    <label>Subtitle</label>
                    <input className="scms-input" value={sectionForm.subtitle} onChange={(e) => setSectionForm((v) => ({ ...v, subtitle: e.target.value }))} maxLength={300} />
                  </div>
                  <div className="scms-field">
                    <label>Display order</label>
'@
$new = @'
                  <div className="scms-field scms-span">
                    <label>Subtitle</label>
                    <input className="scms-input" value={sectionForm.subtitle} onChange={(e) => setSectionForm((v) => ({ ...v, subtitle: e.target.value }))} maxLength={300} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Homepage position</label>
                    <select
                      className="scms-select"
                      value={sectionForm.placement || 'after_categories'}
                      onChange={(e) => setSectionForm((v) => ({ ...v, placement: e.target.value }))}
                    >
                      {SECTION_PLACEMENTS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <small>Choose where this section appears. Sections at the same position follow their display order.</small>
                  </div>
                  <div className="scms-field">
                    <label>Display order</label>
'@
$text = Replace-ExactlyOnce $text $old $new 'homepage position selector'

# 8. Correct the outdated integration note and explain where placement is saved.
$old = @'
                    <small>This stores structured section settings. The public homepage will use this content in Batch 3.</small>
'@
$new = @'
                    <small>Structured content for this section. The homepage position is saved automatically in this JSON content when you save the draft.</small>
'@
$text = Replace-ExactlyOnce $text $old $new 'section content helper text'

# Write only after every expected source block has matched exactly once.
Copy-Item -LiteralPath $target -Destination $backup
Set-Content -LiteralPath $target -Value $text -Encoding UTF8
Write-Host "Updated StoreHomepageCMS.jsx successfully." -ForegroundColor Green
Write-Host "Original backup: $backup"
