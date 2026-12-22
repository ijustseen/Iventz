from unittest import TestCase
from scripts.linz import convert

STAMP = '2026-12-21T12:00:00+00:00'


class LinzTest(TestCase):
    def test_sessions_and_untrusted_html(self):
        xml = """<?xml version="1.0" encoding="ISO-8859-1"?>
        <events><event id="77" freeofcharge="0">
          <title>Führung</title><location>Linz</location>
          <description><![CDATA[<b>Hallo</b> &amp; willkommen!]]></description>
          <tags><tag>Wissen &amp; Kurse</tag></tags>
          <date dFrom="2027-03-28 02:30:00"/>
          <date dFrom="2027-03-28 12:00:00"/>
          <date dFrom="2027-03-28 12:00:00"/>
          <date dFrom="2027-03-27 12:00:00"/>
        </event></events>""".encode()
        event, = convert(xml, STAMP)
        self.assertEqual(event['title'], 'Führung')
        self.assertEqual(event['topic'], 'Learning')
        self.assertEqual(event['summary'], 'Hallo & willkommen!')
        self.assertIsNone(event['price'])
        self.assertEqual([s['start'] for s in event['slots']], [
            '2027-03-27T11:00:00+00:00', '2027-03-28T10:00:00+00:00'])
        self.assertEqual(convert(xml, STAMP)[0]['slots'], event['slots'])

    def test_bad_feeds(self):
        for raw in [b'<!DOCTYPE events><events/>', b'<events/>', b'<other/>', b'X'*(12*1024*1024+1)]:
            with self.assertRaises(ValueError):
                convert(raw, STAMP)
