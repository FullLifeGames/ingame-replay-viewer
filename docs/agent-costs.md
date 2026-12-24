# Agent costs

What the wave agents spend, the change of 11.12.2026 that aims to cut it, and the numbers that wave 10's booking compares against.

## The change of 11.12.2026

The user asked for the changes of ps-dashboard-2's wave review, adapted to this project.

- `wave-builder` runs at effort medium, and `wave-builder-opus` (Opus, effort medium, the same body) takes a step that a builder ended STUCK or that the planner marks hard.
- The builders and the tester keep their prompt cache for an hour (`experimental.cacheTtl: 1h`). The planner, the reviewer and the scout keep five minutes: the planner rarely waits, and on the baseline's requests the hour's dearer writes would cost it 12 % more.
- A builder waits for its own runs as a background task and resumes when the run ends, as before. A builder that waits in steps polls, which the rules forbid, and only 67 of 826 rewrites came after a wait of more than an hour.
- A lane step runs on devbox only its touched specs and what CI cannot run. CI runs `npm run check` on every pushed lane branch, and the lane's last step and the stage's pull request run it on devbox.
- A wave paces itself to the plan's weekly allowance, which every project of the account shares.
- A follow-up of the same step within 50 minutes goes to the same agent.

## Baseline, 20.11. to 11.12.2026

Read from the transcripts of every agent of the project, from the oldest one kept (20.11.) to the start of the change. The dollars are an estimate at API list prices, not a bill: per million tokens, Opus $4 input, $5 or $8 for a cache write of five minutes or an hour, $0.20 for a cache read and $20 output. Sonnet costs half of that on every line.

Every sub-agent ran on Opus at its role's effort. The user's settings force the sub-agents' model, so the roles that name Sonnet or Haiku ran on Opus too.

| Role                         | Runs |   Estimate | Share | Cache writes in the role | Rewrites after a wait |
| ---------------------------- | ---: | ---------: | ----: | -----------------------: | --------------------: |
| `wave-builder`               |  569 |     $2,817 |  60 % |                     39 % |     826 (1.5 per run) |
| main session                 |    2 |       $627 |  13 % |                     36 % |                     · |
| `wave-planner`               |  100 |       $618 |  13 % |                     25 % |                    12 |
| `wave-reviewer`              |   95 |       $429 |   9 % |                     25 % |                     0 |
| `wave-tester`                |   20 |       $135 |   3 % |                     48 % |      45 (2.2 per run) |
| scouts, fetches, other roles |   22 |        $62 |   1 % |                          |                       |
| All                          |  808 | **$4,688** |       |                          |                       |

A rewrite is a request that writes at least half of its prompt (over 20,000 tokens) into the cache again after five minutes or more without a request.

- Builders handed back 541 steps as STEP DONE or LANE DONE and 17 as STUCK (3.0 %), at about $5.20 and 9.9 million tokens per step done. 97 builder runs (17 %) carried a fix in their task name.
- Builders lived 530 hours, 374 of them in 892 waits of five minutes or more.
- Builder rewrites by the wait before them: 351 after 5 to 10 minutes, 310 after 10 to 30, 98 after 30 to 60, 67 after more than an hour ($47).
- With a one-hour cache on the same requests: builders −8 %, the tester −12 %, the planner +12 %.
- Usage limits stopped the work three times, 108 hours in all: 8.5 hours on 26.11., 77 hours from 1.12. to 4.12., 23 hours on 9.12. and 10.12.

## The change of 21.12.2026

The user moved the roles to Opus 5.6 and Sonnet 5.6. Each agent file names its model by its full ID, so a new release changes nothing until someone edits the file.

- Opus 5.6: `wave-planner`, `wave-builder-opus` and `wave-tester`. Before, all three ran on Opus 5.5.
- Sonnet 5.6: `wave-builder` and `wave-reviewer`, before on Sonnet 5.5, and `wave-scout`, before on Haiku 5.5. Haiku has no 5.6, so the integrator chose Sonnet for the scout (W9-198).
- The efforts and the cache times stay as the change of 11.12.2026 set them. The list prices of Opus and Sonnet are the same in both versions.
- The scout's price per token rises about twentyfold. Its share of the spend was under 1 %.
- No gate asks for the usage meter any more, and no share of the allowance slows a wave down. One builder lane runs when the user says that the allowance runs short.

## Wave 9 on the trial, 11.12. to 14.12.2026

Read the same way, from the start of the trial to 14.12.2026, all on the models before the change of 21.12.2026. The tester did not run. The trial also ended the setting that forced every sub-agent onto Opus, so the builder and the reviewer ran on Sonnet 5.5 and the scout on Haiku 5.5.

| Role                | Runs | Estimate | Share | Cache writes in the role | Rewrites after a wait |
| ------------------- | ---: | -------: | ----: | -----------------------: | --------------------: |
| main session        |    1 |     $134 |  28 % |                     40 % |                     · |
| `wave-builder-opus` |   24 |     $138 |  29 % |                     46 % |      10 (0.4 per run) |
| `wave-builder`      |   49 |     $100 |  21 % |                     30 % | 2 (under 0.1 per run) |
| `wave-planner`      |   11 |      $62 |  13 % |                     35 % |                     1 |
| `wave-reviewer`     |   19 |      $40 |   8 % |                     25 % |                     1 |
| scouts, fetches     |    3 | under $1 |       |                          |                       |
| All                 |  107 | **$473** |       |                          |                       |

- Both builders together: 67 steps done at about $3.55 each, against $5.21 in the baseline. A step cost $2.18 on `wave-builder` and $6.56 on `wave-builder-opus`, which takes the hard ones. Most of the drop is Sonnet's price: with every builder request at Opus prices a step would cost $5.04.
- 3 of 73 builder runs ended STUCK (4.1 %), and 6 carried a fix in their task name (8 %, against 17 %).
- Rewrites after a wait fell from 1.5 to 0.2 per builder run. Cache writes kept their share of builder spend, 39 %, since an hour's cache costs more to write.

## Wave 10 on the models of 21.12.2026, 21.12. to 24.12.2026

Read the same way, from wave 9's last merge to 24.12.2026, 03:58, with stage 6 built and its pull request open.

| Role                | Runs | Estimate | Share | Cache writes in the role | Rewrites after a wait |
| ------------------- | ---: | -------: | ----: | -----------------------: | --------------------: |
| main session        |    1 |     $203 |  36 % |                     40 % |                     8 |
| `wave-builder`      |   59 |     $132 |  23 % |                     47 % |      23 (0.4 per run) |
| `wave-builder-opus` |   12 |     $104 |  18 % |                     60 % |      14 (1.2 per run) |
| `wave-planner`      |   11 |      $67 |  12 % |                     56 % |                     9 |
| `wave-reviewer`     |   19 |      $35 |   6 % |                     32 % |                     0 |
| `wave-tester`       |    4 |      $21 |   4 % |                     72 % |       5 (1.2 per run) |
| fetches             |    1 | under $1 |       |                          |                       |
| All                 |  107 | **$562** |       |                          |                       |

Against the baseline and wave 9, both builders together:

| Figure                                       | Baseline | Wave 9 | Wave 10 |
| -------------------------------------------- | -------: | -----: | ------: |
| Estimate per step done                       |    $5.20 |  $3.55 |   $3.32 |
| The same with every request at Opus prices   |    $5.20 |  $5.04 |   $5.18 |
| Million tokens per step done                 |      9.9 |   10.3 |     7.5 |
| Ended STUCK                                  |    3.0 % |  4.1 % |     0 % |
| Runs with a fix or a repair in the task name |     17 % |    8 % |    14 % |
| Rewrites per run                             |      1.5 |    0.2 |     0.5 |
| Cache writes in the builders' spend          |     39 % |   39 % |    52 % |

- A step cost $2.23 on `wave-builder` and $8.65 on `wave-builder-opus`, which took 12 of the 71.
- The drop per step is the smaller model's price. At one price a step costs what it did before the trial, with a quarter fewer tokens and more of them written to the cache.
- The long waits come from the machine's queue, which another project shares: builders lived 109 hours, 82 of them in waits of five minutes or more. A wait past an hour makes the cache's hour lapse, and the hard steps waited longest, 26 of their 33 hours.
- No usage limit stopped the work.
- The full check ran on the build machine at each stage's end and at some lanes' ends. CI ran it on every pushed step. The trial's plan named its runs per lane step as a figure to compare; nobody kept that count, so the table leaves it out.

The user kept the trial at the gate of wave 10 on 24.12.2026 (`agent-trial` a).
