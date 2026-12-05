import csv

# Read the original CSV and extract non-bloodline rows
# Target columns: G=Name, J=en, L=Spouse, N=first_appearance_ref, O=Birth_Year, P=Death_Year

with open('c:/Users/Marco/Documents/GitHub/MapBible/public/data/family.csv', newline='', encoding='utf-8') as f:
    reader = csv.DictReader(f)
    non_bloodline = []
    
    for row in reader:
        main_val = row.get('Main', '').strip()
        if main_val.upper() != 'Y':
            extracted = [
                row.get('Name', '').strip(),           # G: Name
                row.get('en', '').strip(),             # J: en
                row.get('Spouse', '').strip(),         # L: Spouse
                row.get('first_appearance_ref', '').strip(),  # N: first_appearance_ref
                row.get('Birth_Year', '').strip(),     # O: Birth_Year
                row.get('Death_Year', '').strip()      # P: Death_Year
            ]
            non_bloodline.append(extracted)

print(f'Non-bloodline count: {len(non_bloodline)}')
print('First 5 entries:')
for entry in non_bloodline[:5]:
    print(entry)

# Write to new CSV
with open('c:/Users/Marco/Documents/GitHub/MapBible/public/data/nonbloodline_family.csv', 'w', newline='', encoding='utf-8') as f:
    writer = csv.writer(f)
    # Header row
    writer.writerow(['Name', 'en', 'Spouse', 'first_appearance_ref', 'Birth_Year', 'Death_Year'])
    # Data rows
    for entry in non_bloodline:
        writer.writerow(entry)

print('\nWritten to: c:/Users/Marco/Documents/GitHub/MapBible/public/data/nonbloodline_family.csv')