# Speed and memory benchmarks

This page shows how fast the Gostman command line starts, how much memory it uses, and how it copes with big collections and big responses, with the exact commands so you can repeat every number on your own machine. Only things that were measured are listed. Numbers that need the desktop window, and every number for another client, are left empty and marked, with the steps to fill them in.

The numbers come from one low-spec laptop that was also in use for other work, so a quiet machine will probably give lower times. The scripts are in the [benchmarks folder](https://github.com/kunalgoesbyken/gostman/tree/main/benchmarks) of the repository.

## What was measured

All of these use the `gostman` command line, built from the repository with the release flags, and a small local server on `127.0.0.1`. The command line shares its request engine, folder reader and runner with the desktop app, but it has no window, so these are not the desktop app's start time or memory. See [Not measured here](#not-measured-here).

- **Process start:** `gostman version`, the time for the program to start and exit.
- **Opening a folder:** `gostman run <folder> --only nothing-matches` reads every request file in the folder, finds that no request matches and exits with status 2 before sending anything.
- **Running a folder:** `gostman run <folder>` reads the folder and sends every request to the local server, which answers each one with a 48-byte JSON body.
- **Big responses:** `gostman send GET <url>`, and a folder with one request, against a server that answers with a JSON array of the size you ask for.
- **Scripts:** a folder of 400 requests with no checks, with one check each, or with one post-response script each.

Every case started a fresh process. Times are wall-clock time from starting the process until it exits. Memory is the peak the operating system recorded for the process: the **working set** is the most memory it held in RAM, and **private** is the most memory it asked the system to keep for itself.

## Machine

| | |
| --- | --- |
| CPU | Intel Core i5-9300H, 2.40 GHz, 4 cores, 8 threads |
| RAM | 15.8 GB |
| Disk | NVMe SSD, Kingston OM8PCP3512F-AI1 |
| OS | Windows 11 Home Single Language, build 26300 |
| Power | Balanced plan, on AC |
| Go | 1.27.1 for these runs. Releases are built with Go 1.26.11 and `GOEXPERIMENT=jsonv2`, which Go 1.27 turns on by default. |
| Build | commit `f68128e9`, `go build -tags grpcnotrace -trimpath -ldflags "-s -w"` (the flags the release workflow uses), 29.95 MB |
| Date | 1 December 2026 |
| Load | Not quiet. A browser, a chat app and the benchmark server were open, and total CPU use read between 27% and 84% in the samples taken before and after each batch. Memory is much less affected by this than time. |

## Results

### Starting the command line

Fifteen runs. Median, with the lowest and highest in brackets.

| Case | Time | Peak working set | Peak private |
| --- | --- | --- | --- |
| `gostman version` | 40 ms (23 to 58 ms); a second batch of 15 gave 32 ms (29 to 38 ms) | 14.1 MB | 48.6 MB |

### Opening and running a folder of requests

Five runs each, three for 20,000 requests. The folders come from `benchmarks/workspacegen`: three levels of folders with six subfolders each (258 folders) and the requests spread over them, one YAML file each. The 5,000-request folder is 5,260 files and 1.35 MB.

| Requests | Open only: time | Open only: peak working set | Open and run: time | Open and run: CPU time | Open and run: peak working set | Open and run: peak private |
| --- | --- | --- | --- | --- | --- | --- |
| 0 (empty workspace) | 100 ms (93 to 119) | 39.8 MB | 180 ms (138 to 276) | 203 ms | 40.2 MB | 71.6 MB |
| 1 | 229 ms (170 to 343) | 47.4 MB | 243 ms (230 to 264) | 375 ms | 49.8 MB | 80.3 MB |
| 100 | 358 ms (308 to 460) | 50.0 MB | 408 ms (336 to 546) | 609 ms | 54.9 MB | 84.3 MB |
| 1,000 | 1,060 ms (898 to 1,236) | 113.1 MB | 1,645 ms (1,535 to 2,186) | 3,046 ms | 111.2 MB | 142.5 MB |
| 5,000 | 3,269 ms (2,596 to 4,054) | 393.5 MB | 7,673 ms (7,165 to 9,392) | 11,765 ms | 394.5 MB | 426.4 MB |
| 20,000 | 16,074 ms (15,556 to 17,787) | 1,142.6 MB | 35,995 ms (33,835 to 44,389) | 50,265 ms | 1,432.5 MB | 1,466.2 MB |

A second batch of five runs of the 5,000-request case, later in the same session, gave 2,488 ms (2,170 to 3,205) to open and 7,375 ms (6,719 to 8,218) to open and run, with a peak working set of 377.6 MB and 385.5 MB.

In plain words:

- A folder of 5,000 requests opens in about 2.5 to 3.3 seconds on this machine, and opening and sending all 5,000 takes about 7.4 to 7.7 seconds (in one run, the report's own line said the sends took 4.6 seconds of that).
- Memory grows with the number of requests: about 50 MB for 100, 113 MB for 1,000, 394 MB for 5,000 and 1.1 GB for 20,000. A 20,000-request folder works, but it is not light. This is the biggest cost these measurements found: the command line holds the whole collection in memory while it runs.
- Sending adds little memory on top of opening.

### Large responses

Five runs each, three for 50 MB and above. The body is a JSON array of small objects, sent with a length (and once without one, as chunks). `gostman send` prints a short summary and the first 8 KB of the body by default.

| Case | Time | Peak working set | Peak private |
| --- | --- | --- | --- |
| Empty body | 119 ms (97 to 139) | 41.5 MB | 72.2 MB |
| 1 MB | 112 ms (102 to 122) | 42.3 MB | 73.0 MB |
| 5 MB | 130 ms (109 to 144) | 51.4 MB | 82.2 MB |
| 5 MB, sent as chunks with no length | 271 ms (174 to 290) | 54.1 MB | 84.7 MB |
| 20 MB | 129 ms (122 to 215) | 79.9 MB | 111.0 MB |
| 50 MB | 203 ms (153 to 481) | 139.8 MB | 170.6 MB |
| 100 MB offered, 50 MB kept | 246 ms (223 to 259) | 141.5 MB | 172.6 MB |
| 20 MB, print the first 256 KB (`--max-body 262144`) | 227 ms (170 to 324) | 79.9 MB | 110.5 MB |
| 20 MB, pick one value with `--select '$[99999].email'` | 1,094 ms (1,024 to 1,380) | 381.7 MB | 412.6 MB |
| Folder with one request, 5 MB response | 187 ms (146 to 344) | 52.6 MB | 83.2 MB |
| Folder with one request, 20 MB response | 200 ms (179 to 249) | 82.4 MB | 112.7 MB |
| Server not reachable (exit status 3) | 179 ms (141 to 213) | 40.2 MB | 70.8 MB |

- The engine keeps at most 50 MB of a response, so a 100 MB answer ends at 52,428,800 bytes and memory stops growing there. See [Troubleshooting](troubleshooting.md).
- Holding a response costs about twice its size at the peak (the 20 MB body took the process from about 41 MB to about 80 MB).
- Picking a value out of a 20 MB body with a JSONPath parses all of it, which is why that row is slower and uses about 380 MB.
- A window does more with a big body than the command line does. How the desktop and web apps behave on a 20 MB body (drawing it, searching it, scrolling it) was measured earlier and is in [`benchmarks/results.md`](https://github.com/kunalgoesbyken/gostman/blob/main/benchmarks/results.md) with its date and build. It was not measured again for this page.

### Checks and scripts

Five runs each. 400 GET requests in one folder, run with `gostman run <folder>`, each answered by the local server.

| Collection | Time | CPU time | Peak working set | Peak private |
| --- | --- | --- | --- | --- |
| No checks | 900 ms (592 to 1,303) | 1,281 ms | 68.7 MB | 99.5 MB |
| One check per request (`res.status` equals 200) | 1,731 ms (1,566 to 2,287) | 2,781 ms | 69.1 MB | 99.5 MB |
| One post-response script per request | 5,166 ms (3,404 to 6,528) | 12,750 ms | 95.9 MB | 124.7 MB |

Checks are cheap and scripts are not: every script gets a fresh JavaScript runtime so that nothing leaks from one script to the next. See [Run, load test and scan](runner-load-and-scan.md). The scripted time here is longer than the 2,040 ms in `benchmarks/results.md` for the same kind of collection on 25 October because of the load on the machine this time; the CPU time of 12.8 seconds is close to the 13 seconds the changelog gives for 1.25.0.

## Not measured here

These need the desktop window, a browser, or both. The machine used for this page is shared, so no window or browser was started. Each stays blank until someone runs the command.

| Number | Gostman desktop | How to measure it |
| --- | --- | --- |
| Cold start to a visible window | not measured here | `.\bench.ps1 -Apps Gostman -Runs 5 -SettleSeconds 20 -DataDir C:\bench\data` |
| Idle memory (working set and private, whole process tree) | not measured here | the same command; the app process and the WebView2 processes are all counted |
| Memory after opening a 5,000-request folder | not measured here | `go run ./benchmarks/workspacegen -out C:\bench\ws5000`, then `.\bench.ps1 -Apps Gostman -DataDir C:\bench\data -Workspace C:\bench\ws5000` |
| Time to show a 5 MB JSON response in the window | not measured here | the steps under [Time to open a 5 MB JSON response](#4-time-to-open-a-5-mb-json-response) |
| Web app: first tree row, tree scroll, search, 20 MB response | not measured here | `node benchmarks/web-bench.mjs --url http://127.0.0.1:3911 --data C:\bench\ws5000.json --runs 3 --browser <path to chrome.exe>`, after `npm run build:web` and `npx vite preview --config vite.web.config.js --port 3911`, as in [`benchmarks/README.md`](https://github.com/kunalgoesbyken/gostman/blob/main/benchmarks/README.md) |

`-DataDir` points the app at a separate data folder, so a benchmark run never reads or changes your own collections. Earlier desktop and web results, from older builds, are in [`benchmarks/results.md`](https://github.com/kunalgoesbyken/gostman/blob/main/benchmarks/results.md). They are dated and carry their own caveats; do not read them as current numbers.

## Reproduce

You need Go (the version in `go.mod`), PowerShell on Windows, Node 22 or newer for the test server, and a clone of the repository. Nothing is downloaded or installed by these steps. Use a machine with nothing else open, on AC power, and write down the machine line.

Build the command line the way releases do, outside the checkout:

```powershell
$env:GOEXPERIMENT = 'jsonv2'
go build -tags grpcnotrace -trimpath -ldflags "-s -w" -o C:\bench\bin\gostman.exe ./cmd/gostman
go build -o C:\bench\bin\workspacegen.exe ./benchmarks/workspacegen
```

Make the folders. `workspacegen` points every request at `http://127.0.0.1:3901`:

```powershell
foreach ($n in 1, 100, 1000, 5000, 20000) { C:\bench\bin\workspacegen.exe -out C:\bench\ws$n -requests $n }
C:\bench\bin\gostman.exe init C:\bench\ws0
```

Save this as `C:\bench\server.js` and start it with `node C:\bench\server.js`. It answers every path with a small JSON body, and `/big?mb=N` with a JSON array of about N MB:

```javascript
const http = require('http')
const small = JSON.stringify({ ok: true, id: 1, name: 'item', items: [1, 2, 3] })
const cache = {}
const bigBody = (mb) => (cache[mb] ??= JSON.stringify(Array.from({ length: Math.ceil(mb * 9000) }, (_, i) => ({ id: i, name: 'user ' + i, email: 'user' + i + '@example.com', active: true, score: (i % 1000) + 0.5, tags: ['a', 'b', 'c'] }))))
http.createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1')
  const body = url.pathname === '/big' ? bigBody(Number(url.searchParams.get('mb'))) : small
  response.setHeader('content-type', 'application/json')
  response.setHeader('content-length', Buffer.byteLength(body))
  response.end(body)
}).listen(3901, '127.0.0.1')
```

In a second window, time a run and read its peak memory. The function asks Windows for the peak working set and the peak private memory of the finished process, so a short peak is not missed:

```powershell
function Measure-Peak($exe, $arguments) {
  if (-not ('PeakMemory' -as [type])) {
    Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class PeakMemory {
  [StructLayout(LayoutKind.Sequential)] struct Counters { public uint Cb, PageFaults; public UIntPtr PeakWorkingSet, WorkingSet, QuotaPeakPaged, QuotaPaged, QuotaPeakNonPaged, QuotaNonPaged, Pagefile, PeakPagefile; }
  [DllImport("psapi.dll")] static extern bool GetProcessMemoryInfo(IntPtr process, out Counters counters, uint size);
  public static double[] Read(IntPtr process) {
    Counters c; c.Cb = (uint)Marshal.SizeOf(typeof(Counters));
    GetProcessMemoryInfo(process, out c, c.Cb);
    return new[] { (double)(ulong)c.PeakWorkingSet / 1048576, (double)(ulong)c.PeakPagefile / 1048576 };
  }
}
"@
  }
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $p = Start-Process $exe -ArgumentList $arguments -PassThru -NoNewWindow -RedirectStandardOutput "$env:TEMP\bench-out.txt" -RedirectStandardError "$env:TEMP\bench-err.txt"
  $handle = $p.Handle
  $p.WaitForExit()
  $peak = [PeakMemory]::Read($handle)
  '{0:N0} ms, peak working set {1:N1} MB, peak private {2:N1} MB, exit {3}' -f $watch.ElapsedMilliseconds, $peak[0], $peak[1], $p.ExitCode
}
```

Then run it on the cases you want:

```powershell
Measure-Peak C:\bench\bin\gostman.exe 'run C:\bench\ws5000 --only nothing-matches'
Measure-Peak C:\bench\bin\gostman.exe 'run C:\bench\ws5000'
Measure-Peak C:\bench\bin\gostman.exe 'send GET http://127.0.0.1:3901/big?mb=20'
```

`--only nothing-matches` exits with status 2 on purpose; the time is still the time to open the folder. The tables above were read the same way. Expect times within a few tens of percent of the tables on similar hardware, and memory within a few percent.

## Comparing with other clients

This page gives no figures for Postman, Bruno or Yaak, because none were measured and none come from a source that measured these same things. To compare fairly, measure every client on the same machine, on the same day, with the same files, and put your numbers next to Gostman's.

| Measure | Gostman desktop | Postman | Bruno | Yaak |
| --- | --- | --- | --- | --- |
| Cold start to usable | not measured here | run it yourself | run it yourself | run it yourself |
| Idle memory | not measured here | run it yourself | run it yourself | run it yourself |
| Memory after opening a 5,000-request collection | not measured here | run it yourself | run it yourself | run it yourself |
| Time to open a 5 MB JSON response | not measured here | run it yourself | run it yourself | run it yourself |

### Set up once

1. Use one machine on AC power with the same power plan for every client, and close everything else, including the other clients.
2. Install each client from its own download. Write down its version and whether you are signed in. Start each one by hand once and get past the sign-in, update and welcome screens, so first-run setup is not in the numbers.
3. Make the 5,000-request collection in the formats the clients read, from the folder `workspacegen` made:

   ```powershell
   C:\bench\bin\workspacegen.exe -out C:\bench\ws5000
   C:\bench\bin\gostman.exe export C:\bench\ws5000 --format postman --out C:\bench\ws5000.postman_collection.json
   C:\bench\bin\gostman.exe export C:\bench\ws5000 --format bruno --out C:\bench\ws5000-bruno
   ```

   Use the Postman file for Postman and for Yaak ([Yaak imports Postman Collection v2 and v2.1 files](https://yaak.app/docs/collaboration/import-and-export-data)), and the `ws5000-bruno` folder for Bruno, which opens a folder as a collection. In Gostman, open `C:\bench\ws5000` as a folder. If a client refuses the import or cuts it short, write that down instead of a number.
4. Start the test server from the steps above, so a 5 MB response is one request to `http://127.0.0.1:3901/big?mb=5`.

### 1. Cold start to usable

A cold start here means a new process with a warm disk cache, not a reboot. For a figure after a reboot, restart the machine and take one run.

- Gostman: run `.\bench.ps1 -Apps Gostman -Runs 5` in the `benchmarks` folder. It reports the time until the main window has a title. Postman and Bruno are in the same script (`-Apps Gostman,Postman,Bruno`). Yaak is not, so add an entry for it to the catalog at the top of `bench.ps1`, with the path of its installed exe, after checking that path on your machine.
- A window title can show before the app is ready, so check the number against a screen recording at 60 frames per second: count from the launch command to the first frame where you can type in the URL field and press Send. Report the bigger of the two and say which one you used.
- Take five runs and report the median and the spread.

### 2. Idle memory

- Start the client on its normal start screen with no collection open, wait 20 seconds, and add up the working set and the private bytes of the client's whole process tree, including its helper and browser-engine processes.
- `bench.ps1` does this for the clients it knows, after `-SettleSeconds 20`. For a client you started by hand, add up its tree with this, after putting its process name where `NAME` is (the name without `.exe`):

  ```powershell
  $root = (Get-Process NAME | Sort-Object StartTime | Select-Object -First 1).Id
  $all = Get-CimInstance Win32_Process
  $ids = @($root); $i = 0
  while ($i -lt $ids.Count) { $ids += ($all | Where-Object ParentProcessId -eq $ids[$i]).ProcessId; $i++ }
  $p = $ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue }
  '{0:N0} MB working set, {1:N0} MB private, {2} processes' -f (($p | Measure-Object WorkingSet64 -Sum).Sum / 1MB), (($p | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB), $p.Count
  ```

- The working set counts memory shared between processes more than once, so it overstates; private bytes leave shared code out. Report both.

### 3. Memory after opening a 5,000-request collection

- Start the client fresh, open or import the 5,000-request collection from the setup, wait until the sidebar shows it, wait 20 seconds, then measure the process tree as in the idle test.
- For Gostman, `.\bench.ps1 -Apps Gostman -DataDir C:\bench\data -Workspace C:\bench\ws5000` opens the folder on start and reports the same two numbers. Its start time then includes reading the folder.
- Report the difference from the idle number as well as the total.

### 4. Time to open a 5 MB JSON response

- In each client, send `GET http://127.0.0.1:3901/big?mb=5` with no scripts, tests or visualisers.
- Record the screen at 60 frames per second. The time is from the click on Send to the first frame where the body is on screen and you can scroll it. Read the frame counts from the video; do not trust a stopwatch.
- Note what the client did with the body (shown whole, shown cut off, shown as plain text, or an offer to format it), because that is part of the answer. Gostman shows a body over 500,000 characters as plain text and offers **Format anyway**; see [Requests and responses](requests-and-responses.md). The web app keeps only the first 3 MB of a response, so use the desktop app for this test.
- Repeat it with `mb=20`, a size where the choices of each client show.
- Take five runs and report the median and the spread.

### Optional: the command line

Compare each client's command line on the same 5,000-request collection with `Measure-Command`: `gostman run C:\bench\ws5000`, `bru run` inside the Bruno folder after `npm install -g @usebruno/cli`, and `newman run C:\bench\ws5000.postman_collection.json` after `npm install -g newman`. Point all of them at the test server and report the exit status too, because a client that stops early is not faster.

## Limits of these numbers

- One machine, one day, one build. Another CPU, disk or Windows build gives other times.
- Times on a busy machine are noisy; look at the lowest value as well as the median.
- The server is on the same machine, so there is no network delay. Real servers are slower, and that is the same for every client.
- The response body is regular generated JSON, which is easier to parse than many real bodies.
- The folder holds generated requests with short bodies. Real collections with long scripts, large bodies or many environments take longer and use more memory.
- Do not publish numbers you did not measure yourself.
