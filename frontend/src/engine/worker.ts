import { analyze } from "./analyze";

self.onmessage = async ({data}: MessageEvent<{file:File, fraction:number}>) => {
  try {
    const {file, fraction} = data;
    if (file.size > 5*1024*1024) throw new Error("Choose a CSV under 5 MiB.");
    let text:string;
    try {
      text = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    } catch {
      throw new Error("Save the file as a UTF-8 CSV and try again.");
    }
    const result = analyze(text,file.name,fraction, stage => self.postMessage({stage}));
    self.postMessage({result});
  } catch (error) {
    self.postMessage({error: error instanceof Error ? error.message : "Unable to read this CSV."});
  }
};
