/* The own-page rule and labels, without a browser: node own.test.mjs */
import assert from "node:assert/strict";
import { decide } from "./src/own/decide.js";
import { spots } from "./src/own/spots.js";
const says = (a, b, p) => decide(a, b, p).outcome;
for (const [a, b] of [["Rakhit Sharma", "Rakhit Sharma"], [" Rakhit  Sharma ", "Rakhit Sharma"], ["2,945.00", "2,945.00"], ["NV-86990", "NV-86990"], ["José Díaz", "José Díaz"]]) assert.equal(says(a, b), "accept", a);
for (const [a, b] of [["Rakshit Sharma", "Rakhit Sharma"], ["29,450.0", "2,945.00"], ["NV-8699O", "NV-86990"], ["rakhit sharma", "Rakhit Sharma"], ["Rakhit\u200b Sharma", "Rakhit Sharma"], ["Rаkhit Sharma", "Rakhit Sharma"], ["Rakhit Sharma", ""], ["Ieela Rao", "leela Rao"], ["रमेश", "रमेश"], ["", "Rakhit"]]) assert.equal(says(a, b), "review", a);
assert.equal(says("Rakhit Sharma", "Rakhit Sharma", ["The photo is blurred"]), "review");
const img = { w: 600, h: 100, d: new Uint8ClampedArray(600 * 100 * 3).fill(255) }; for (let y = 20; y < 40; y++) for (let x = 20; x < 500; x += 3) img.d.fill(0, (y * 600 + x) * 3, (y * 600 + x) * 3 + 3);
const got = spots(img, [{ box: [20, 18, 150, 42], text: "Student Name" }, { box: [300, 18, 460, 42], text: "Asha Rao" }]);
assert.equal(got.find(s => s.box[0] > 250).name, "Student Name"); const close = spots(img, [{ box: [20, 18, 280, 42], text: "Name of the Student" }, { box: [295, 18, 460, 42], text: "Asha Rao" }]); assert.equal(close.length, 2); assert.equal(close[1].name, "Name of the Student"); console.log("own page: rule and labels OK");
