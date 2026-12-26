from pathlib import Path
import tempfile
import unittest
import standby

class Validation(unittest.TestCase):
    def test_session(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            last={'revision':4,'officialMint':None}
            mint='A'*44
            new={'revision':5,'officialMint':mint}
            session=standby.begin(last,root)
            self.assertIsNone(standby.receive(root,session))
            for wrong in [last,{**new,'revision':6},{**new,'officialMint':'B'*44}]:
                with self.assertRaises(ValueError):
                    standby.deliver(root,session,wrong,mint)
            standby.deliver(root,session,new,mint)
            with self.assertRaises(FileExistsError):
                standby.deliver(root,session,new,mint)
            self.assertEqual(standby.receive(root,session),mint)
            standby.cancel(session,root)
            with self.assertRaises(ValueError):
                standby.deliver(root,session,new,mint)
            self.assertIsNone(standby.waiting(root))
            fresh=standby.begin(last,root)
            self.assertIsNone(standby.receive(root,fresh))
            with self.assertRaises(ValueError):
                standby.receive(root,session)
            with self.assertRaises(ValueError):
                standby.begin(new,root)
    def test_symbol(self):
        for info in [{},{'extensions':[{'extension':'tokenMetadata','state':{'symbol':'TEST'}}]}]:
            with self.assertRaises(ValueError):standby.check_symbol(info)
        standby.check_symbol({'extensions':[{'extension':'tokenMetadata','state':{'symbol':'BURNONE'}}]})
if __name__=='__main__': unittest.main()
