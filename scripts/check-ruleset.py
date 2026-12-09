#!/usr/bin/env python3
"""Checks .github/rulesets/main.json against the workflows.

Every required status check must be a job that exists and runs on every pull request.
A required check that is path-filtered, scheduled-only, skipped on PRs by its `if`, or
renamed would block every PR
it doesn't run on, so this fails CI before that can happen. It also lists jobs that run
on every PR but aren't required, as a reminder.

    python3 scripts/check-ruleset.py
Exit codes: 0 ok, 1 a required check is wrong.
"""
import glob, itertools, json, os, sys
import yaml

root = os.path.join(os.path.dirname(__file__), '..')
ruleset = json.load(open(os.path.join(root, '.github/rulesets/main.json')))
required = [c['context'] for r in ruleset['rules'] if r['type'] == 'required_status_checks'
            for c in r['parameters']['required_status_checks']]

jobs = {}  # check name -> (workflow, runs on every PR)
for f in sorted(glob.glob(os.path.join(root, '.github/workflows/*.yml'))):
    wf = yaml.safe_load(open(f))
    on = wf.get(True, wf.get('on'))  # YAML reads the key "on" as True
    on = {on: None} if isinstance(on, str) else ({k: None for k in on} if isinstance(on, list) else on)
    pr = on.get('pull_request', False) if 'pull_request' in on else False
    every_pr = 'pull_request' in on and not (isinstance(pr, dict) and ('paths' in pr or 'paths-ignore' in pr or 'branches' in pr))
    for jid, job in wf['jobs'].items():
        name = job.get('name', jid)
        # A job whose condition rules out pull requests never reports on one.
        cond = str(job.get('if', '')).replace('"', "'").replace(' ', '')
        skips_pr = "github.event_name!='pull_request'" in cond or ("github.event_name=='" in cond and "github.event_name=='pull_request'" not in cond and '||' not in cond)
        job_every_pr = every_pr and not skips_pr
        matrix = (job.get('strategy') or {}).get('matrix') or {}
        keys = [k for k in matrix if k not in ('include', 'exclude')]
        if keys and '${{ matrix.' in name:
            for combo in itertools.product(*[matrix[k] for k in keys]):
                n = name
                for k, v in zip(keys, combo): n = n.replace('${{ matrix.%s }}' % k, str(v))
                jobs[n] = (os.path.basename(f), job_every_pr)
        else:
            jobs[name] = (os.path.basename(f), job_every_pr)

bad = 0
for c in required:
    if c not in jobs:
        print(f'✗ required check "{c}" is not a job in any workflow'); bad += 1
    elif not jobs[c][1]:
        print(f'✗ required check "{c}" ({jobs[c][0]}) does not run on every pull request'); bad += 1
    else:
        print(f'✓ {c} ({jobs[c][0]})')
optional = sorted(n for n, (_, every) in jobs.items() if every and n not in required)
if optional:
    print('\nRuns on every PR but not required: ' + ', '.join(optional))
print(f'\n{len(required)} required checks, {bad} problem(s)')
sys.exit(1 if bad else 0)
