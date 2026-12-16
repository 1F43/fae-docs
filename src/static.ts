/** Starts the reader for a static documentation site. */

import "@fae-suite/docs/reader.css";
import { startReader } from "./reader";

export const { state, root, prefs, savePrefs, setMode } = startReader();
