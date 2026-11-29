import re

with open(r'c:\Users\Marco\Documents\GitHub\MapBible\src\bible.js', 'r', encoding='utf8') as f:
    content = f.read()

# Find the first getJsonUrl function (at line 29, already consolidated)
# and remove the duplicate (at lines 164-175)

# Strategy: Find "function getJsonUrl(version) {" and keep the first occurrence
# then remove the second one

# Find all occurrences of "function getJsonUrl"
positions = []
start = 0
while True:
    pos = content.find('function getJsonUrl(version) {', start)
    if pos == -1:
        break
    positions.append(pos)
    start = pos + 1

print(f"Found {len(positions)} getJsonUrl functions at positions: {positions}")

if len(positions) >= 2:
    # Remove the duplicate (second occurrence)
    # Keep the first one and the loadBibleVersionData function
    first_pos = positions[0]
    second_pos = positions[1]
    
    # Find where the first getJsonUrl ends (look for the closing } followed by newline and async function)
    # Search for the pattern after the first getJsonUrl
    after_first = content[first_pos:]
    
    # Find async function loadBibleVersionData after the first getJsonUrl
    loadbible_in_after = after_first.find('async function loadBibleVersionData')
    if loadbible_in_after >= 0:
        # Keep from async function loadBibleVersionData onwards
        keep_start = first_pos + loadbible_in_after
        # But we need to include the content between first getJsonUrl end and loadBibleVersionData
        # Actually, let's just remove the second getJsonUrl function entirely
        
        # Find the content between first getJsonUrl closing and the second getJsonUrl
        # The first getJsonUrl ends with "}" - find it
        first_close = after_first.find('}')
        if first_close >= 0:
            # The first function ends at first_close, but we need to include the newline after
            # Actually, let's just reconstruct: content before second getJsonUrl + content from loadBibleVersionData onwards
            
            # Find where the second getJsonUrl starts in the original content
            # And remove from there to just before async function loadBibleVersionData
            
            # Get everything before the second getJsonUrl
            before_second = content[:second_pos]
            
            # Find async function loadBibleVersionData in the remaining content after second getJsonUrl
            after_second = content[second_pos:]
            loadbible_after = after_second.find('async function loadBibleVersionData')
            if loadbible_after >= 0:
                # Keep from loadBibleVersionData onwards
                keep_start_in_second = second_pos + loadbible_after
                new_content = before_second + content[keep_start_in_second:]
            else:
                new_content = before_second
        else:
            new_content = content[:second_pos]
    else:
        new_content = content[:second_pos]
    
    with open(r'c:\Users\Marco\Documents\GitHub\MapBible\src\bible.js', 'w', encoding='utf8') as f:
        f.write(new_content)
    print("Successfully removed duplicate getJsonUrl!")
else:
    print("Only one getJsonUrl function found, no duplicate to remove.")