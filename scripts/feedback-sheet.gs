const FEEDBACK_HEADERS = ['created_at', 'message', 'photo_url', 'category', 'submission_id'];

function doPost(e) {
    let input;
    try {
        input = JSON.parse(e.postData.contents);
    } catch {
        return feedbackResponse(false);
    }

    const properties = PropertiesService.getScriptProperties();
    const token = properties.getProperty('MAPBIBLE_FEEDBACK_TOKEN');
    if (!token || token.length < 32 || input?.token !== token) return feedbackResponse(false);

    const row = input.row;
    if (!Array.isArray(row) || row.length !== FEEDBACK_HEADERS.length ||
        !row.every(value => typeof value === 'string') ||
        !/^[a-z0-9_-]{1,128}$/i.test(row[4])) {
        console.error('Invalid feedback row');
        return feedbackResponse(false);
    }

    const lock = LockService.getScriptLock();
    let acquired = false;
    try {
        lock.waitLock(10000);
        acquired = true;
        const spreadsheetId = properties.getProperty('FEEDBACK_SPREADSHEET_ID');
        const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('Feedback');
        if (!sheet || sheet.getRange('A1:E1').getValues()[0].some((value, i) => value !== FEEDBACK_HEADERS[i])) {
            console.error('Feedback sheet is missing or its headers do not match');
            return feedbackResponse(false);
        }

        const lastRow = sheet.getLastRow();
        if (lastRow > 1 && sheet.getRange(2, 5, lastRow - 1, 1)
            .createTextFinder(row[4]).matchEntireCell(true).matchCase(true).findNext()) {
            return feedbackResponse(true);
        }

        Sheets.Spreadsheets.Values.append({ values: [row] }, spreadsheetId, 'Feedback!A:E', {
            valueInputOption: 'RAW',
            insertDataOption: 'INSERT_ROWS'
        });
        return feedbackResponse(true);
    } catch {
        console.error('Feedback write failed; check the spreadsheet ID, Sheets service, and permissions');
        return feedbackResponse(false);
    } finally {
        if (acquired) lock.releaseLock();
    }
}

function feedbackResponse(ok) {
    return ContentService.createTextOutput(JSON.stringify({ ok }))
        .setMimeType(ContentService.MimeType.JSON);
}
