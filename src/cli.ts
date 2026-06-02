#!/usr/bin/env node

import { Command } from "commander";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { basename, dirname, join, parse as parsePath } from "node:path";
import { glob } from "glob";
import { convertTcxToFit } from "./index.js";

const program = new Command();

program
  .name("tcx2fit")
  .description("Convert TCX files to FIT format")
  .argument("<inputs...>", "TCX file path(s) or glob patterns")
  .option("-o, --output-dir <dir>", "Output directory")
  .option("--dry-run", "Preview conversions without writing")
  .action(async (inputs: string[], options: { outputDir?: string; dryRun?: boolean }) => {
    const files: string[] = [];

    for (const input of inputs) {
      const matched = await glob(input);
      if (matched.length === 0) {
        console.error(`No files matched: ${input}`);
        process.exitCode = 1;
        continue;
      }
      files.push(...matched);
    }

    let successCount = 0;
    let errorCount = 0;

    for (const file of files) {
      try {
        const tcxContent = readFileSync(file, "utf-8");
        const fitFiles = convertTcxToFit(tcxContent);
        const { dir, name } = parsePath(file);
        const outDir = options.outputDir ?? dir;

        if (options.outputDir && !options.dryRun) {
          mkdirSync(outDir, { recursive: true });
        }

        for (let i = 0; i < fitFiles.length; i++) {
          const suffix = fitFiles.length > 1 ? `-${i + 1}` : "";
          const outName = `${name}${suffix}.fit`;
          const outPath = join(outDir, outName);

          if (options.dryRun) {
            console.log(`[dry-run] ${file} -> ${outPath}`);
          } else {
            writeFileSync(outPath, fitFiles[i]);
            console.log(`${file} -> ${outPath}`);
          }
        }
        successCount++;
      } catch (err: any) {
        console.error(`Error processing ${file}: ${err.message}`);
        errorCount++;
        process.exitCode = 1;
      }
    }

    console.error(`\n${successCount} file(s) converted, ${errorCount} error(s)`);
  });

program.parse();
