/**
 * Downloads the exact photos the accuracy runs used, from the public PlantVillage dataset.
 *
 * The photos are not stored in this repository: they belong to the dataset, not to us, and a
 * checkout of them would hide which set was used. This script pins the set by file name, so a
 * re-run uses the same 96 photos, not "some leaf photos".
 *
 *   node evidence/fetch-photos.mjs          # writes evidence/photos and evidence/photos-heldout
 *   node evidence/fetch-photos.mjs --check  # prints how many are present, downloads nothing
 *
 * Then:
 *   GEMINI_API_KEY=... node evidence/accuracy.mjs evidence/photos-heldout heldout
 */
import fs from "node:fs";
import path from "node:path";

const BASE = "https://raw.githubusercontent.com/spMohanty/PlantVillage-Dataset/master/raw/color/";
const ROOT = "evidence";

const PHOTOS = [
  { set: "photos", cls: "Tomato___Early_blight", file: "011aa278-a39e-40b0-b6e4-2e2f835889f0___RS_Erly.B_8251.JPG" },
  { set: "photos", cls: "Tomato___Early_blight", file: "01861c93-ea8b-4820-aaa8-cc6003b3e75b___RS_Erly.B_7855.JPG" },
  { set: "photos", cls: "Tomato___Early_blight", file: "01f87f04-ff38-4aba-b7d1-587aa06e5282___RS_Erly.B_7851.JPG" },
  { set: "photos", cls: "Tomato___Early_blight", file: "0208ed52-1b28-4c9c-88e3-4667581e1109___RS_Erly.B_7829.JPG" },
  { set: "photos", cls: "Tomato___Early_blight", file: "023fe2d4-6e1d-40ce-99ae-85ba90f436ff___RS_Erly.B_6354.JPG" },
  { set: "photos", cls: "Tomato___Early_blight", file: "0378db62-5231-4eff-815d-c0deb0043e80___RS_Erly.B_7464.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "013f987a-9371-4763-a104-ea6f326e584b___GHLB2_Leaf_8556.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "01425d17-4c97-46e3-b395-c1453b78ab78___GHLB2_Leaf_9100.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "014d4972-1301-46d3-afc4-56470b774137___GHLB2_Leaf_8831.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "014eee0c-8000-4762-b4b8-63ecc2fadc13___GHLB2ES_Leaf_69.1.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "01527fac-41e4-484c-af41-1ed7bc3b5ce6___RS_Late.B_6134.JPG" },
  { set: "photos", cls: "Tomato___Late_blight", file: "0172b2ff-6f6f-43e1-9a63-ea4bb2bce450___GHLB_PS_Leaf_17_Day_9.jpg" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "015c2613-fb1c-4f31-88f1-c7e5be9ddc97___JR_Sept.L.S_8431.JPG" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "0176f68f-a3d8-473b-9bea-c075a5507b34___JR_Sept.L.S_2504.JPG" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "01f54ad9-9c03-4ffd-86f4-829fc2939120___Matt.S_CG_0702.JPG" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "021f9747-f308-4694-859b-10f541a0e63c___JR_Sept.L.S_2506.JPG" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "026c9801-8f0c-41b6-adfe-12704eafa73d___Keller.St_CG_1939.JPG" },
  { set: "photos", cls: "Tomato___Septoria_leaf_spot", file: "0286577f-36c8-4b0d-bbf5-404993cd089d___Matt.S_CG_1422.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "01700b46-3800-46c6-ab81-09a5f50af525___RS_HL_0108.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "0172e56c-8bb8-4e75-8ac7-509df81393e8___RS_HL_0580.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "017a4026-813a-4983-887a-4052bb78c397___RS_HL_0218.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "0184dc6b-bfc1-4515-ac59-bbadaf524e1a___GH_HL_Leaf_422.1.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "01c1da17-8d9f-4d69-8a1e-58d37453d3c3___RS_HL_9641.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "00cab05d-e87b-4cf6-87d8-284f3ec99626___FAM_B.Rot_3244.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "00cff577-afd4-4e36-ac9c-a52aa6ae5949___FAM_B.Rot_0508.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "012658ed-f0a3-4791-a996-7115dd1e6e3b___FAM_B.Rot_3036.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "017268b1-c25c-4299-a566-1b7ba3f1591e___FAM_B.Rot_3014.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "01d4aa8b-cc91-4475-b80c-b5b0ca10f1f6___FAM_B.Rot_3050.JPG" },
  { set: "photos", cls: "Grape___Black_rot", file: "02a1df6c-97ec-41d4-b00c-9510741a39dc___FAM_B.Rot_0552.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "0267d4ca-522e-4ca0-b1a2-ce925e5b54a2___RS_Early.B_7020.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "028f9b73-142f-499a-9c7b-d7c1ed5e5506___RS_Early.B_8546.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "034959c1-f1e8-4a79-a6d5-3c1d14efa2f3___RS_Early.B_7136.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "03b0d3c1-b5b0-48f4-98aa-f8904670290f___RS_Early.B_7051.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "042135e2-e126-4900-9212-d42d900b8125___RS_Early.B_8791.JPG" },
  { set: "photos", cls: "Potato___Early_blight", file: "044c3abc-0bc9-45fb-8fd5-094aeb605f90___RS_Early.B_8044.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "01270f5c-a44b-4da7-9398-289088c197ab___RS_LB_2517.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "01a8cc9f-074a-4866-87c8-bb5a9e3895b4___RS_LB_2968.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "01ad74ce-eb28-42c7-9204-778d17cfd45c___RS_LB_2669.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "0201bf8e-27e3-4c92-ae97-2fb4f665b5d3___RS_LB_4320.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "02212653-e92b-49aa-96b7-9497af51e502___RS_LB_3151.JPG" },
  { set: "photos", cls: "Potato___Late_blight", file: "02282fee-ba3f-460e-91e0-630204ab96c2___RS_LB_5031.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "0be9d721-82f5-42c3-b535-7494afe01dbe___RS_HL_1814.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "0f4ebc5a-d646-436a-919d-961342997cde___RS_HL_4183.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "1106c3fc-92cb-41a6-a6c6-8f08b9b45108___RS_HL_1914.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "111cd9d8-4d27-4225-be9e-d29b21cf56b9___RS_HL_5419.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "142fb983-2166-4a0f-b99b-a6c21e99987e___RS_HL_5398.JPG" },
  { set: "photos", cls: "Potato___healthy", file: "14484ea5-9c34-427c-abe4-2743265aced0___RS_HL_4204.JPG" },
  { set: "photos", cls: "Tomato___healthy", file: "01f98912-9627-4ce0-8f0f-e451b7acbb6c___RS_HL_0509.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "0012b9d2-2130-4a06-a834-b1f3af34f57e___RS_Erly.B_8389.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "0034a551-9512-44e5-ba6c-827f85ecc688___RS_Erly.B_9432.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "004cbe60-8ff9-4965-92df-e86694d5e9ba___RS_Erly.B_8253.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "00c5c908-fc25-4710-a109-db143da23112___RS_Erly.B_7778.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "00e7c4b2-3005-4558-9cfa-235e356cb7a8___RS_Erly.B_7844.JPG" },
  { set: "dev", cls: "Tomato___Early_blight", file: "0114f7b3-7f56-4bef-aa47-7a82da142d4b___RS_Erly.B_7437.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "0003faa8-4b27-4c65-bf42-6d9e352ca1a5___RS_Late.B_4946.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "00355ec2-f12c-4015-b8f9-94354f69ce22___RS_Late.B_5311.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "005a2c1f-4e15-49e4-9e5c-61dc3ecf9708___RS_Late.B_5096.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "005e3b43-9050-47da-9498-f9ecdcc703b3___RS_Late.B_5104.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "008ebb44-eb77-4843-b621-4b88b5df7d43___RS_Late.B_5188.JPG" },
  { set: "dev", cls: "Tomato___Late_blight", file: "00ce4c63-9913-4b16-898c-29f99acf0dc3___RS_Late.B_4982.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "002533c1-722b-44e5-9d2e-91f7747b2543___Keller.St_CG_1831.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "0025c401-7785-49c5-8bef-780a8a0d3652___Matt.S_CG_2694.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "006c018a-bb21-4a24-b1ff-d8b2864a7354___Matt.S_CG_6192.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "009bb542-f0c0-40f2-98a7-f547c5adec45___Matt.S_CG_1355.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "009ce7ca-77de-4e4e-9f59-bec9162df779___Matt.S_CG_7403.JPG" },
  { set: "dev", cls: "Tomato___Septoria_leaf_spot", file: "00f16858-f392-4d9e-ad9f-efab8049a13f___JR_Sept.L.S_8368.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "000146ff-92a4-4db6-90ad-8fce2ae4fddd___GH_HL_Leaf_259.1.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "000bf685-b305-408b-91f4-37030f8e62db___GH_HL_Leaf_308.1.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "0031da2a-8edd-468f-a8b1-106657717a32___RS_HL_0105.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "003944fc-3b99-4a0f-9ed4-0e07352fd8b3___RS_HL_9844.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "00bce074-967b-4d50-967a-31fdaa35e688___RS_HL_0223.JPG" },
  { set: "dev", cls: "Tomato___healthy", file: "014b5e19-7917-4d76-b632-b5dd31d999ec___RS_HL_9640.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "0012b9d2-2130-4a06-a834-b1f3af34f57e___RS_Erly.B_8389.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "0034a551-9512-44e5-ba6c-827f85ecc688___RS_Erly.B_9432.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "004cbe60-8ff9-4965-92df-e86694d5e9ba___RS_Erly.B_8253.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "00c5c908-fc25-4710-a109-db143da23112___RS_Erly.B_7778.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "00e7c4b2-3005-4558-9cfa-235e356cb7a8___RS_Erly.B_7844.JPG" },
  { set: "base", cls: "Tomato___Early_blight", file: "0114f7b3-7f56-4bef-aa47-7a82da142d4b___RS_Erly.B_7437.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "0003faa8-4b27-4c65-bf42-6d9e352ca1a5___RS_Late.B_4946.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "00355ec2-f12c-4015-b8f9-94354f69ce22___RS_Late.B_5311.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "005a2c1f-4e15-49e4-9e5c-61dc3ecf9708___RS_Late.B_5096.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "005e3b43-9050-47da-9498-f9ecdcc703b3___RS_Late.B_5104.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "008ebb44-eb77-4843-b621-4b88b5df7d43___RS_Late.B_5188.JPG" },
  { set: "base", cls: "Tomato___Late_blight", file: "00ce4c63-9913-4b16-898c-29f99acf0dc3___RS_Late.B_4982.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "002533c1-722b-44e5-9d2e-91f7747b2543___Keller.St_CG_1831.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "0025c401-7785-49c5-8bef-780a8a0d3652___Matt.S_CG_2694.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "006c018a-bb21-4a24-b1ff-d8b2864a7354___Matt.S_CG_6192.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "009bb542-f0c0-40f2-98a7-f547c5adec45___Matt.S_CG_1355.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "009ce7ca-77de-4e4e-9f59-bec9162df779___Matt.S_CG_7403.JPG" },
  { set: "base", cls: "Tomato___Septoria_leaf_spot", file: "00f16858-f392-4d9e-ad9f-efab8049a13f___JR_Sept.L.S_8368.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "00090b0f-c140-4e77-8d20-d39f67b75fcc___FAM_B.Rot_0376.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "003d09ef-e16c-4e8a-badf-847d46cb3dc0___FAM_B.Rot_3184.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "004175d8-dc74-4285-8401-3cc9565730bb___FAM_B.Rot_0626.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "006efc68-9e46-4168-921c-10ef8065702c___FAM_B.Rot_3470.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "00905d40-bddf-460e-b348-1dbb6a34653b___FAM_B.Rot_0664.JPG" },
  { set: "base", cls: "Grape___Black_rot", file: "0093ee81-2439-414c-bfb5-a5b6cd6aea72___FAM_B.Rot_3429.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "001187a0-57ab-4329-baff-e7246a9edeb0___RS_Early.B_8178.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "002a55fb-7a3d-4a3a-aca8-ce2d5ebc6925___RS_Early.B_8170.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "009c8c31-f22d-4ffd-8f16-189c6f06c577___RS_Early.B_7885.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "00d8f10f-5038-4e0f-bb58-0b885ddc0cc5___RS_Early.B_8722.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "0182e991-97f0-4805-a1f7-6e1b4306d518___RS_Early.B_7015.JPG" },
  { set: "base", cls: "Potato___Early_blight", file: "02578b86-b234-4ac0-9bc3-691b5610e2bf___RS_Early.B_7562.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "0051e5e8-d1c4-4a84-bf3a-a426cdad6285___RS_LB_4640.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "00695906-210d-4a9d-822e-986a17384115___RS_LB_4026.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "006cc01a-1888-4326-9b62-a65cb55a6377___RS_LB_5207.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "0085ef03-aec3-431a-99a1-de286e10c0cf___RS_LB_2949.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "00b1f292-23dd-44d4-aad3-c1ffb6a6ad5a___RS_LB_4479.JPG" },
  { set: "base", cls: "Potato___Late_blight", file: "0114b195-844c-4978-93a9-b0d5aae010f1___RS_LB_2738.JPG" },
  { set: "base", cls: "Potato___healthy", file: "00fc2ee5-729f-4757-8aeb-65c3355874f2___RS_HL_1864.JPG" },
  { set: "base", cls: "Potato___healthy", file: "03da9931-e514-4cc7-b04a-8f474a133ce5___RS_HL_1830.JPG" },
  { set: "base", cls: "Potato___healthy", file: "04481ca2-f94c-457e-b785-1ac05800b7ec___RS_HL_1930.JPG" },
  { set: "base", cls: "Potato___healthy", file: "046641c1-f837-49eb-b5f2-4109910a027c___RS_HL_1878.JPG" },
  { set: "base", cls: "Potato___healthy", file: "07dfb451-4378-49d1-b699-33a5fc49ff07___RS_HL_5399.JPG" },
  { set: "base", cls: "Potato___healthy", file: "0b3e5032-8ae8-49ac-8157-a1cac3df01dd___RS_HL_1817.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "000146ff-92a4-4db6-90ad-8fce2ae4fddd___GH_HL_Leaf_259.1.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "000bf685-b305-408b-91f4-37030f8e62db___GH_HL_Leaf_308.1.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "0031da2a-8edd-468f-a8b1-106657717a32___RS_HL_0105.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "003944fc-3b99-4a0f-9ed4-0e07352fd8b3___RS_HL_9844.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "00bce074-967b-4d50-967a-31fdaa35e688___RS_HL_0223.JPG" },
  { set: "base", cls: "Tomato___healthy", file: "014b5e19-7917-4d76-b632-b5dd31d999ec___RS_HL_9640.JPG" },
];

const check = process.argv.includes("--check");
let present = 0;
let missing = 0;
for (const p of PHOTOS) {
  const dir = path.join(ROOT, p.set === "photos" ? "photos" : "photos-heldout", p.cls);
  const file = path.join(dir, p.file.replace(/ /g, "_"));
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) { present += 1; continue; }
  if (check) { missing += 1; continue; }
  fs.mkdirSync(dir, { recursive: true });
  const res = await fetch(BASE + encodeURIComponent(p.cls) + "/" + encodeURIComponent(p.file));
  if (!res.ok) { console.error("missed " + p.cls + "/" + p.file + " HTTP " + res.status); missing += 1; continue; }
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  present += 1;
  await new Promise((r) => setTimeout(r, 150));
}
console.log((check ? "present: " : "downloaded or present: ") + present + ", missing: " + missing + " of " + PHOTOS.length);
