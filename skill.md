# Skill Documentation

This file tracks commands extracted from cline to terminal, along with any syntax errors encountered and their resolutions. Each time a new section is added, it can be recalled from this document.

## Command Log

| # | Command | Purpose | Status | Notes |
|---|---------|---------|--------|-------|
| 1 | `npm install` | Install project dependencies | ✅ Completed | Initial setup |
| 2 | `npm run dev` | Start development server | ✅ Completed | Local development |
| 3 | `node --test tests/priority3.test.js` | Run tests | ✅ Completed | Test suite |
| 4 | `vite build` | Build production version | ⏳ Pending | To be executed |

## Syntax Error Tracker

| # | Error Description | Command That Failed | Resolution | Date |
|---|-------------------|---------------------|------------|------|
| 1 | Example: Missing semicolon | `const x = 1` | Added semicolon | |
| 2 | Example: Undefined variable | `console.log(y)` | Defined variable y | |

## Project-Specific Error Handling Patterns

This section documents common error patterns specific to the MapBible project:

| Error Type | Common Causes | Prevention/Handling |
|------------|---------------|---------------------|
| **JSON Parse Errors** | - Invalid JSON in `json/` folder<br>- Corrupted offline data files<br>- Failed online data sync<br>- Missing closing brackets in `.js` files | - Validate JSON before use with `try/catch`<br>- Fallback to backup data<br>- Check file encoding (UTF-8)<br>- Use `JSON.parse()` with error handling |
| **Leaflet Map Errors** | - Missing map tiles<br>- Invalid API keys<br>- Cross-origin resource sharing issues | - Initialize map with `captureAsyncErrors: true`<br>- Show error fallback UI<br>- Use HTTPS for tile requests<br>- Check console for CORS errors |
| **Import/Module Errors** | - Missing imports<br>- Circular dependencies<br>- Wrong file paths in `src/` | - Run `npm install` to ensure all deps<br>- Check `config.ts` for path configs<br>- Use absolute paths from project root<br>- Verify `package.json` dependencies |
| **Service Worker Errors** | - `_headers` misconfiguration<br>- HTTP instead of HTTPSlocalhost<br>- Scope boundary violations | - Verify `_headers` file has correct headers<br>- Test on `localhost` or HTTPS<br>- Keep service worker scope minimal<br>- Check `navigator.serviceWorker` support |
| **Database/Google Sheets Sync Errors** | - API rate limiting<br>- Invalid spreadsheet ID<br>- Network timeouts<br>- Permission errors | - Implement retry logic with exponential backoff<br>- Validate spreadsheet URL format<br>- Show user-friendly error messages<br>- Fallback to offline data on failure |
| **TypeScript Type Errors** | - Missing type definitions<br>- Incompatible types<br>- Undefined variable usage | - Run `npm run type-check` if available<br>- Use type assertions where needed<br>- Initialize variables before use<br>- Check `@types/node` and `@types/web` versions |

### Example Error Handling Pattern

```javascript
// Example: Safe JSON loading with fallback
function loadJSONSafely(filePath) {
  try {
    const raw = fetch(filePath).text(); // or readFileSync
    const data = JSON.parse(raw);
    return data;
  } catch (error) {
    console.error(`Failed to load ${filePath}:`, error);
    // Fallback to local backup or default data
    return getDefaultData();
  }
}

// Example: Map initialization with error capture
const map = L.map('map', {
  captureAsyncErrors: true,
  // ... other options
});

// Error handler for map events
map.on('error', (e) => {
  console.error('Map error:', e);
  showMapErrorFallback();
});
```

## New Sections Added

Each time a new skill or command section is learned, add it to the table above. This ensures that:
- New sections can be recalled later
- Syntax errors are documented before proceeding to terminal
- The skill log stays current with project needs

### Adding a New Section

1. Identify the new command/skill to document
2. Execute the command in terminal
3. If a syntax error occurs:
   - Record the error in the "Syntax Error Tracker" table
   - Fix the error
   - Update the "Command Log" with the successful command
4. Add the new section to the "New Sections Added" area
5. Save and version the skill.md file

## Recent Updates

- **2026-11-29**: Initial skill.md creation for MapBible project
- Tracking cline-to-terminal command extraction
- Syntax error handling protocol established