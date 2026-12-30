using System;
using System.Globalization;
using System.Speech.Recognition;
using System.Text;
using System.Threading;

namespace TutionBoardSpeech
{
    internal class Program
    {
        private static string EscapeJson(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            var sb = new StringBuilder(s.Length + 8);
            foreach (char c in s)
            {
                if (c == '\\') sb.Append("\\\\");
                else if (c == '"') sb.Append("\\\"");
                else if (c == '\n') sb.Append("\\n");
                else if (c == '\r') sb.Append("\\r");
                else if (c == '\t') sb.Append("\\t");
                else sb.Append(c);
            }
            return sb.ToString();
        }

        private static void EmitJson(string json)
        {
            Console.WriteLine(json);
            Console.Out.Flush();
        }

        public static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            SpeechRecognitionEngine engine = null;
            try
            {
                var info = SpeechRecognitionEngine.InstalledRecognizers();
                if (info.Count == 0)
                {
                    EmitJson("{\"type\":\"error\",\"error\":\"No Windows speech recognizer installed\"}");
                    return;
                }

                RecognizerInfo chosen = info[0];
                foreach (var r in info)
                {
                    if (r.Culture.Name.StartsWith("en", StringComparison.OrdinalIgnoreCase))
                    {
                        chosen = r;
                        break;
                    }
                }

                engine = new SpeechRecognitionEngine(chosen);
                engine.LoadGrammar(new DictationGrammar());
                engine.SetInputToDefaultAudioDevice();

                engine.SpeechHypothesized += (s, e) =>
                {
                    if (e.Result != null && !string.IsNullOrWhiteSpace(e.Result.Text))
                    {
                        EmitJson("{\"type\":\"result\",\"isFinal\":false,\"text\":\"" + EscapeJson(e.Result.Text) + "\"}");
                    }
                };

                engine.SpeechRecognized += (s, e) =>
                {
                    if (e.Result != null && !string.IsNullOrWhiteSpace(e.Result.Text))
                    {
                        EmitJson("{\"type\":\"result\",\"isFinal\":true,\"text\":\"" + EscapeJson(e.Result.Text) + "\"}");
                    }
                };

                engine.RecognizeCompleted += (s, e) =>
                {
                    if (e.Error != null)
                    {
                        EmitJson("{\"type\":\"error\",\"error\":\"" + EscapeJson(e.Error.Message) + "\"}");
                    }
                };

                engine.RecognizeAsync(RecognizeMode.Multiple);
                EmitJson("{\"type\":\"ready\"}");

                string line;
                while ((line = Console.ReadLine()) != null)
                {
                    if (line.Trim().Equals("quit", StringComparison.OrdinalIgnoreCase)) break;
                }
            }
            catch (Exception ex)
            {
                EmitJson("{\"type\":\"error\",\"error\":\"" + EscapeJson(ex.Message) + "\"}");
            }
            finally
            {
                if (engine != null)
                {
                    try { engine.RecognizeAsyncCancel(); } catch { }
                    try { engine.Dispose(); } catch { }
                }
            }
        }
    }
}
