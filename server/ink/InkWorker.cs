using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Text;
using System.Web.Script.Serialization;
using Microsoft.Ink;

namespace InkWorkerApp
{
    internal static class Program
    {
        private static Recognizer PickRecognizer(Recognizers recognizers, string lang)
        {
            bool wantHindi = !string.IsNullOrEmpty(lang) &&
                             lang.StartsWith("hi", StringComparison.OrdinalIgnoreCase);
            foreach (Recognizer r in recognizers)
            {
                if (r.Languages == null || r.Languages.Length == 0) continue;
                foreach (short lcid in r.Languages)
                {
                    if (wantHindi && (lcid == 1081 || lcid == 57)) return r;
                    if (!wantHindi && (lcid == 1033 || lcid == 13321 || lcid == 4105)) return r;
                }
            }
            return recognizers.GetDefaultRecognizer();
        }

        private static string RecognizeStrokes(Recognizers recognizers, object[] strokesObj, string lang, double aspect)
        {
            if (strokesObj == null || strokesObj.Length == 0) return "";
            Recognizer rec = PickRecognizer(recognizers, lang);
            if (rec == null) return "";

            if (aspect <= 0.1 || aspect > 10.0) aspect = 1.6;

            var rawStrokes = new List<List<double[]>>();
            double minX = double.MaxValue, maxX = double.MinValue;
            double minY = double.MaxValue, maxY = double.MinValue;

            foreach (object sObj in strokesObj)
            {
                var ptsList = sObj as ArrayList;
                if (ptsList == null)
                {
                    var dict = sObj as Dictionary<string, object>;
                    if (dict != null && dict.ContainsKey("points"))
                    {
                        ptsList = dict["points"] as ArrayList;
                    }
                }
                if (ptsList == null || ptsList.Count == 0) continue;

                var rawPts = new List<double[]>(ptsList.Count);
                foreach (object pObj in ptsList)
                {
                    var pair = pObj as ArrayList;
                    if (pair == null || pair.Count < 2) continue;
                    double nx = Convert.ToDouble(pair[0]);
                    double ny = Convert.ToDouble(pair[1]);
                    if (nx < minX) minX = nx;
                    if (nx > maxX) maxX = nx;
                    if (ny < minY) minY = ny;
                    if (ny > maxY) maxY = ny;
                    rawPts.Add(new[] { nx, ny });
                }
                if (rawPts.Count > 0) rawStrokes.Add(rawPts);
            }

            if (rawStrokes.Count == 0) return "";

            // Preserve true canvas aspect ratio so letters like v/r/u/w stay proportional
            double spanX = Math.Max(0.01, (maxX - minX) * aspect);
            double spanY = Math.Max(0.01, maxY - minY);
            double scale = 2200.0 / spanY;
            if (spanX * scale > 22000.0) scale = 22000.0 / spanX;

            using (var ink = new Ink())
            {
                foreach (var rawPts in rawStrokes)
                {
                    var points = new List<Point>();
                    for (int i = 0; i < rawPts.Count; i++)
                    {
                        double x = (rawPts[i][0] - minX) * aspect * scale + 500.0;
                        double y = (rawPts[i][1] - minY) * scale + 500.0;
                        if (i > 0)
                        {
                            double prevX = (rawPts[i - 1][0] - minX) * aspect * scale + 500.0;
                            double prevY = (rawPts[i - 1][1] - minY) * scale + 500.0;
                            double dist = Math.Sqrt((x - prevX) * (x - prevX) + (y - prevY) * (y - prevY));
                            int steps = Math.Min(24, (int)(dist / 100.0));
                            for (int s = 1; s < steps; s++)
                            {
                                double t = (double)s / steps;
                                points.Add(new Point(
                                    (int)Math.Round(prevX + (x - prevX) * t),
                                    (int)Math.Round(prevY + (y - prevY) * t)
                                ));
                            }
                        }
                        points.Add(new Point((int)Math.Round(x), (int)Math.Round(y)));
                    }
                    if (points.Count == 1)
                    {
                        points.Add(new Point(points[0].X + 15, points[0].Y + 15));
                    }
                    ink.CreateStroke(points.ToArray());
                }

                if (ink.Strokes.Count == 0) return "";

                using (RecognizerContext ctx = rec.CreateRecognizerContext())
                {
                    ctx.RecognitionFlags = RecognitionModes.None;
                    ctx.Factoid = Factoid.Default;
                    ctx.Strokes = ink.Strokes;
                    ctx.EndInkInput();
                    RecognitionStatus status;
                    RecognitionResult res = ctx.Recognize(out status);
                    if (res != null && !string.IsNullOrWhiteSpace(res.TopString))
                    {
                        return res.TopString.Trim();
                    }
                }
            }
            return "";
        }

        private static int Main(string[] args)
        {
            Console.InputEncoding = Encoding.UTF8;
            Console.OutputEncoding = Encoding.UTF8;

            var serializer = new JavaScriptSerializer();
            var recognizers = new Recognizers();

            string line;
            while ((line = Console.ReadLine()) != null)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                object idVal = null;
                try
                {
                    var req = serializer.Deserialize<Dictionary<string, object>>(line);
                    if (req != null && req.ContainsKey("id")) idVal = req["id"];
                    string lang = req != null && req.ContainsKey("lang") ? Convert.ToString(req["lang"]) : "en-US";
                    double aspect = req != null && req.ContainsKey("aspect") ? Convert.ToDouble(req["aspect"]) : 1.6;
                    var strokesArr = req != null && req.ContainsKey("strokes") ? req["strokes"] as ArrayList : null;
                    object[] strokesObj = strokesArr != null ? strokesArr.ToArray() : new object[0];

                    string text = RecognizeStrokes(recognizers, strokesObj, lang, aspect);
                    var resp = new Dictionary<string, object>
                    {
                        { "id", idVal },
                        { "ok", true },
                        { "text", text }
                    };
                    Console.WriteLine(serializer.Serialize(resp));
                }
                catch (Exception ex)
                {
                    var errResp = new Dictionary<string, object>
                    {
                        { "id", idVal },
                        { "ok", false },
                        { "text", "" },
                        { "error", ex.Message }
                    };
                    Console.WriteLine(serializer.Serialize(errResp));
                }
            }
            return 0;
        }
    }
}
