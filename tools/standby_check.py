"""Read-only preflight subprocess for the local desktop window."""
import json
import sys
from publish_ca import read,check
import standby

if __name__=='__main__':
    config=read()[1]
    if len(sys.argv)==1:
        print(json.dumps(config))
    else:
        mint,revision=sys.argv[1:]
        standby.validate_target(dict(owner=standby.OWNER,revision=int(revision)),config,mint)
        check(mint,True)
