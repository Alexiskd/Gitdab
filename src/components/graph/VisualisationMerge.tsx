import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import GitGraph2D from "./GitGraph2D";

export default function VisualisationMerge({ owner, repo, branch }: {
  owner: string;
  repo: string;
  branch: string;
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "calc(100vh - 152px)", minHeight: 440 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.75, px: 0.25 }}>
        Visualisation Merge
      </Typography>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <GitGraph2D owner={owner} repo={repo} branch={branch} />
      </Box>
    </Box>
  );
}
