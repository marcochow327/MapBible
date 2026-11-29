import os

with open(r'c:\Users\Marco\Documents\GitHub\MapBible\index.html', 'r', encoding='utf8') as f:
    content = f.read()

# Extract the <style> tag content, excluding the <style> and </style> tags
style_start = content.find('<style>') + len('<style>')
style_end = content.find('</style>')

if style_start >= len('<style>') and style_end > style_start:
    css_content = content[style_start:style_end]
    
    # Ensure output directory exists
    os.makedirs(r'c:\Users\Marco\Documents\GitHub\MapBible\src\styles', exist_ok=True)
    
    # Write to src/styles/main.css
    with open(r'c:\Users\Marco\Documents\GitHub\MapBible\src\styles\main.css', 'w', encoding='utf8') as f:
        f.write(css_content)
    
    print(f"Extracted {len(css_content)} characters of CSS (without <style> tags)")
    print(f"CSS written to src/styles/main.css")
else:
    print("No <style> tag found")