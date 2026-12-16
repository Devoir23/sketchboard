// CommonJS shim: @techstark/opencv-js exports a thenable, which breaks ESM namespace
// handling when imported directly. Returning it from a function keeps it out of the namespace.
module.exports = { load: () => require("@techstark/opencv-js") };
