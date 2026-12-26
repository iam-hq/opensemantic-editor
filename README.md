# Open Semantic Editor

A web-based editor for creating and managing semantic models using Ossie and legacy Open Semantic Interchange (OSI) formats.

## Features

- **Ossie and OSI compatibility**: Edit legacy Ossie 0.1.x documents and Apache Ossie `0.3.0.dev0` documents. The editor normalizes both formats for the existing form and diagram tools, then serializes edits back to the document's versioned format.
- **Editing Modes**:
  - **Visual Editor**: Define datasets and relationships using a visual interface
  - **Form Editor**: Get guided input with a simple form interface
  - **YAML Editor**: Edit semantic models directly in YAML format with code completion
- **Preview**: Live preview of semantic models as HTML
- **Validation**: Get instant feedback on your semantic models

Documents using unregistered future versions remain available in the YAML editor. Form and diagram editing are disabled for those versions to avoid modifying fields the editor does not understand.

## Usage

### Web Editor

Open the editor as web application:

https://editor.opensemantic.com

### Docker

You can also run the editor as a Docker container locally or on your own infrastructure:

```bash
docker run -d -p 4173:4173 opensemantic/editor
```

Then open http://localhost:4173

### Development

```bash
npm install
npm run dev
```

Then open http://localhost:5173

### Embedding

Install the npm package:

```bash
npm install opensemantic-editor
```

Then embed the editor in your application:

```js
import { init } from 'opensemantic-editor';
import 'opensemantic-editor/dist/style.css';

const editor = init({
  container: '#opensemantic-editor',
  yaml: 'version: "0.1.1"\nsemantic_model:\n  - name: "my_model"\n    datasets: []\n',
  onSave: (yaml) => console.log('Saved:', yaml),
});
```


## License

This project is maintained by [Entropy Data](https://entropy-data.com) and licensed under the [MIT LICENSE](LICENSE).
