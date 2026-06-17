import os
import xml.etree.ElementTree as ET
import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# Cache the feed results to avoid rate limiting and speed up loads
cache = {
    "data": None,
    "last_fetched": None
}

def parse_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        response = requests.get(url, timeout=10)
        if response.status_code != 200:
            return None
    except Exception as e:
        print(f"Error fetching release notes: {e}")
        return None
    
    try:
        root = ET.fromstring(response.content)
        # Atom XML Namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        # Unique ID counter for updates
        update_id_counter = 1
        
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns)
            date_str = title.text.strip() if title is not None else "Unknown Date"
            
            updated_elem = entry.find('atom:updated', ns)
            updated_str = updated_elem.text.strip() if updated_elem is not None else ""
            
            link_elem = entry.find('atom:link[@rel="alternate"]', ns)
            link = link_elem.attrib.get('href', '').strip() if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Parse the HTML to extract individual updates split by <h3> (the categories)
            soup = BeautifulSoup(content_html, 'html.parser')
            
            updates = []
            current_type = None
            current_content = []
            
            for child in soup.contents:
                if child.name == 'h3':
                    # Save previous update if there was one
                    if current_type and current_content:
                        raw_html = "".join(str(c) for c in current_content).strip()
                        text_only = BeautifulSoup(raw_html, 'html.parser').get_text().strip()
                        updates.append({
                            'id': f"up-{update_id_counter}",
                            'type': current_type,
                            'content_html': raw_html,
                            'content_text': text_only
                        })
                        update_id_counter += 1
                    current_type = child.get_text().strip()
                    current_content = []
                elif current_type is not None:
                    current_content.append(child)
            
            # Append the last update
            if current_type and current_content:
                raw_html = "".join(str(c) for c in current_content).strip()
                text_only = BeautifulSoup(raw_html, 'html.parser').get_text().strip()
                updates.append({
                    'id': f"up-{update_id_counter}",
                    'type': current_type,
                    'content_html': raw_html,
                    'content_text': text_only
                })
                update_id_counter += 1
                
            # If no h3 found but we have content, treat entire content as an Announcement
            if not updates and content_html.strip():
                text_only = BeautifulSoup(content_html, 'html.parser').get_text().strip()
                updates.append({
                    'id': f"up-{update_id_counter}",
                    'type': 'Announcement',
                    'content_html': content_html.strip(),
                    'content_text': text_only
                })
                update_id_counter += 1
                
            entries.append({
                'date': date_str,
                'updated': updated_str,
                'link': link,
                'updates': updates
            })
            
        return entries
    except Exception as e:
        print(f"Error parsing release notes XML: {e}")
        return None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases', methods=['GET'])
def get_releases():
    # Fetch fresh data or return from cache
    data = parse_release_notes()
    if data is not None:
        cache["data"] = data
        return jsonify({
            "status": "success",
            "data": data
        })
    elif cache["data"] is not None:
        # Fallback to cache if request failed
        return jsonify({
            "status": "success",
            "data": cache["data"],
            "warning": "Failed to fetch live data; showing cached version."
        })
    else:
        return jsonify({
            "status": "error",
            "message": "Failed to fetch BigQuery release notes."
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
